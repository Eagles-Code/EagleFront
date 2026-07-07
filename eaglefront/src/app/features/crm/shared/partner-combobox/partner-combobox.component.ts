import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  forwardRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { PartnerDetailDto, PartnerListItemDto } from '../../../../core/models/partner.model';
import { PartnersService } from '../../../../core/partners/partners.service';
import { crmDisplayName } from '../../crm.util';

@Component({
  selector: 'app-crm-partner-combobox',
  imports: [TranslatePipe],
  templateUrl: './partner-combobox.component.html',
  styleUrl: './partner-combobox.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CrmPartnerComboboxComponent),
      multi: true,
    },
  ],
  host: {
    class: 'crm-partner-combobox-host',
  },
})
export class CrmPartnerComboboxComponent implements ControlValueAccessor {
  private readonly partnersApi = inject(PartnersService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly search$ = new Subject<string>();

  protected readonly query = signal('');
  protected readonly partners = signal<PartnerListItemDto[]>([]);
  protected readonly open = signal(false);
  protected readonly disabled = signal(false);
  protected readonly selectedPublicId = signal<string | null>(null);

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    this.search$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((q) =>
          this.partnersApi.listPaged({
            pageNumber: 1,
            pageSize: 15,
            search: q || null,
            includeInactive: false,
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (r) => this.partners.set(r.items ?? []),
        error: () => this.partners.set([]),
      });

    afterNextRender(() => this.search$.next(''));
  }

  writeValue(value: string | null): void {
    const id = value?.trim() || null;
    this.selectedPublicId.set(id);
    if (!id) {
      this.query.set('');
      return;
    }
    this.partnersApi
      .getByPublicId(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          const item = this.toListItem(p);
          this.partners.set([item]);
          this.query.set(this.partnerLabel(item));
        },
        error: () => this.query.set(''),
      });
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected partnerLabel(p: PartnerListItemDto): string {
    return `${crmDisplayName(p, this.i18n.lang())} (${p.code})`;
  }

  protected onQueryInput(value: string): void {
    this.query.set(value);
    this.open.set(true);
    this.selectedPublicId.set(null);
    this.onChange('');
    this.search$.next(value.trim());
  }

  protected onFocus(): void {
    this.open.set(true);
    if (!this.partners().length) {
      this.search$.next(this.query().trim());
    }
  }

  protected onBlur(): void {
    window.setTimeout(() => {
      this.open.set(false);
      this.onTouched();
      const id = this.selectedPublicId();
      if (!id) {
        return;
      }
      const match = this.partners().find((p) => p.publicId === id);
      if (match) {
        this.query.set(this.partnerLabel(match));
      }
    }, 150);
  }

  protected selectPartner(p: PartnerListItemDto): void {
    this.selectedPublicId.set(p.publicId);
    this.query.set(this.partnerLabel(p));
    this.open.set(false);
    this.onChange(p.publicId);
    this.onTouched();
  }

  private toListItem(p: PartnerDetailDto): PartnerListItemDto {
    return {
      publicId: p.publicId,
      code: p.code,
      partnerType: p.partnerType,
      nameAr: p.nameAr,
      nameEn: p.nameEn,
      countryPublicId: p.countryPublicId,
      openingBalance: p.openingBalance,
      openingBalanceType: p.openingBalanceType,
      isActive: p.isActive,
    };
  }
}
