import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../../core/forms/reveal-form-validation.util';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { PriceListLookupItem } from '../../../../core/models/price-list.model';
import type { PartnerPriceListDetailDto } from '../../../../core/models/partner.model';
import { PartnerPriceListsService } from '../../../../core/partners/partner-price-lists.service';
import { PriceListsService } from '../../../../core/price-lists/price-lists.service';
import { bilingualLabel, resolvePartnerFormError } from '../../partner.util';
import { bindPartnerTabLoad } from './partner-tab-load.util';

@Component({
  selector: 'app-partner-price-lists-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './partner-price-lists-tab.component.html',
  styleUrls: [
    '../../../products/add-edit-product/product-form.shared.scss',
    './partner-sub-entity.shared.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerPriceListsTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly partnerPriceListsApi = inject(PartnerPriceListsService);
  private readonly priceListsApi = inject(PriceListsService);
  protected readonly i18n = inject(I18nService);

  readonly partnerPublicId = input.required<string>();
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly rows = signal<PartnerPriceListDetailDto[]>([]);
  protected readonly priceLists = signal<PriceListLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly adding = signal(false);
  protected readonly lang = this.i18n.lang;
  protected readonly showFieldErrors = signal(false);

  protected readonly addForm = this.fb.nonNullable.group({
    priceListPublicId: ['', Validators.required],
    startDate: [''],
    endDate: [''],
    isActive: [true],
  });

  constructor() {
    bindPartnerTabLoad(() => this.partnerPublicId(), () => this.load());
    this.priceListsApi
      .lookup({ includeInactive: false })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.priceLists.set(items) });
  }

  load(): void {
    this.loading.set(true);
    this.partnerPriceListsApi
      .list(this.partnerPublicId())
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.rows.set(items),
        error: (err) => {
          this.rows.set([]);
          this.saveFailed.emit(resolvePartnerFormError(err, this.i18n));
        },
      });
  }

  priceListLabel(publicId: string): string {
    const pl = this.priceLists().find((x) => x.publicId === publicId);
    return pl ? bilingualLabel(pl.nameAr, pl.nameEn, this.lang()) : publicId;
  }

  priceListOption(pl: PriceListLookupItem): string {
    return bilingualLabel(pl.nameAr, pl.nameEn, this.lang());
  }

  trySave(): void {
    this.addAssignment();
  }

  addAssignment(): void {
    if (!this.canSave()) {
      return;
    }
    if (this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      this.saveFailed.emit('');
      return;
    }
    const raw = this.addForm.getRawValue();
    this.adding.set(true);
    this.partnerPriceListsApi
      .create(this.partnerPublicId(), {
        priceListPublicId: raw.priceListPublicId,
        startDate: raw.startDate?.trim() || null,
        endDate: raw.endDate?.trim() || null,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.adding.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.showFieldErrors.set(false);
          this.addForm.reset({ priceListPublicId: '', startDate: '', endDate: '', isActive: true });
          this.saved.emit();
          this.load();
        },
        error: (err) => this.saveFailed.emit(resolvePartnerFormError(err, this.i18n)),
      });
  }

  deleteRow(row: PartnerPriceListDetailDto): void {
    if (!this.canSave()) {
      return;
    }
    const msg = this.i18n.translate('partnerForm.confirmDeleteRow');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.partnerPriceListsApi
      .delete(this.partnerPublicId(), row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.saveFailed.emit(resolvePartnerFormError(err, this.i18n)),
      });
  }
}
