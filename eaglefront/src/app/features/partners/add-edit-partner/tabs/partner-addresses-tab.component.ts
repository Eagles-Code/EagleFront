import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../../core/forms/reveal-form-validation.util';
import { finalize } from 'rxjs';
import { CountriesLookupService } from '../../../../core/countries/countries-lookup.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { PartnerAddressDetailDto } from '../../../../core/models/partner.model';
import { PartnerAddressesService } from '../../../../core/partners/partner-addresses.service';
import { lookupLabel, resolvePartnerFormError } from '../../partner.util';
import { bindPartnerTabLoad } from './partner-tab-load.util';

@Component({
  selector: 'app-partner-addresses-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './partner-addresses-tab.component.html',
  styleUrls: [
    '../../../products/add-edit-product/product-form.shared.scss',
    './partner-sub-entity.shared.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerAddressesTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly addressesApi = inject(PartnerAddressesService);
  private readonly countriesApi = inject(CountriesLookupService);
  protected readonly i18n = inject(I18nService);

  readonly partnerPublicId = input.required<string>();
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly rows = signal<PartnerAddressDetailDto[]>([]);
  protected readonly countries = signal<CodeLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly adding = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly lang = this.i18n.lang;

  protected readonly addForm = this.fb.nonNullable.group({
    countryPublicId: ['', Validators.required],
    isDefault: [false],
  });

  constructor() {
    bindPartnerTabLoad(() => this.partnerPublicId(), () => this.load());
    this.countriesApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.countries.set(items) });
  }

  load(): void {
    this.loading.set(true);
    this.addressesApi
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

  countryLabel(countryPublicId: string | null): string {
    if (!countryPublicId) {
      return '—';
    }
    const c = this.countries().find((x) => x.publicId === countryPublicId);
    return c ? lookupLabel(c, this.lang()) : '—';
  }

  countryOption(c: CodeLookupItem): string {
    return lookupLabel(c, this.lang());
  }

  trySave(): void {
    this.addAddress();
  }

  addAddress(): void {
    if (!this.canSave()) {
      return;
    }
    if (this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      this.saveFailed.emit('');
      return;
    }
    this.showFieldErrors.set(false);
    const raw = this.addForm.getRawValue();
    this.adding.set(true);
    this.addressesApi
      .create(this.partnerPublicId(), {
        countryPublicId: raw.countryPublicId || null,
        isDefault: raw.isDefault,
      })
      .pipe(finalize(() => this.adding.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.addForm.reset({ countryPublicId: '', isDefault: false });
          this.saved.emit();
          this.load();
        },
        error: (err) => this.saveFailed.emit(resolvePartnerFormError(err, this.i18n)),
      });
  }

  deleteRow(row: PartnerAddressDetailDto): void {
    if (!this.canSave()) {
      return;
    }
    const msg = this.i18n.translate('partnerForm.confirmDeleteRow');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.addressesApi
      .delete(this.partnerPublicId(), row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.saveFailed.emit(resolvePartnerFormError(err, this.i18n)),
      });
  }
}
