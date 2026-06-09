import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AccountsService } from '../../../../core/accounting/accounts.service';
import { CountriesLookupService } from '../../../../core/countries/countries-lookup.service';
import { CurrencyLookupService } from '../../../../core/currencies/currency-lookup.service';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../../core/forms/reveal-form-validation.util';
import { arabicNameValidators, englishNameValidators } from '../../../../core/forms/locale-text.validators';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { AccountChartRowDto } from '../../../../core/models/account.model';
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { PartnerDetailDto } from '../../../../core/models/partner.model';
import {
  BalanceType,
  PartnerType,
  type BalanceTypeValue,
  type PartnerTypeValue,
} from '../../../../core/models/partner.model';
import { PartnersService } from '../../../../core/partners/partners.service';
import {
  defaultOpeningBalanceTypeForPartner,
  filterPartnerLedgerParentAccounts,
} from '../../partner-ledger.util';
import { bilingualLabel, lookupLabel, partnerBalanceAmount, resolvePartnerFormError } from '../../partner.util';

@Component({
  selector: 'app-partner-basic-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './partner-basic-tab.component.html',
  styleUrls: [
    '../../../products/add-edit-product/product-form.shared.scss',
    './partner-basic-tab.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PartnerBasicTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly partnersApi = inject(PartnersService);
  private readonly countriesApi = inject(CountriesLookupService);
  private readonly accountsApi = inject(AccountsService);
  private readonly currenciesApi = inject(CurrencyLookupService);
  protected readonly i18n = inject(I18nService);

  readonly isCreate = input.required<boolean>();
  readonly publicId = input<string | null>(null);
  readonly detail = input<PartnerDetailDto | null>(null);
  readonly canSave = input(true);

  readonly detailLoaded = output<PartnerDetailDto>();
  readonly created = output<string>();
  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly PartnerType = PartnerType;
  protected readonly BalanceType = BalanceType;
  protected readonly lang = this.i18n.lang;

  protected readonly countries = signal<CodeLookupItem[]>([]);
  protected readonly chartAccounts = signal<AccountChartRowDto[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly assignedLedgerAccount = signal<{ code: string; publicId: string | null } | null>(null);
  protected readonly partnerTypeSelection = signal<PartnerTypeValue>(PartnerType.Customer);
  protected readonly showFieldErrors = signal(false);

  protected readonly ledgerParentAccounts = computed(() =>
    filterPartnerLedgerParentAccounts(this.chartAccounts(), this.partnerTypeSelection()),
  );

  protected readonly form = this.fb.nonNullable.group({
    partnerType: [PartnerType.Customer as PartnerTypeValue],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    countryPublicId: [''],
    ledgerParentAccountPublicId: [''],
    ledgerCurrencyPublicId: [''],
    creditLimit: [0],
    openingBalance: [0],
    openingBalanceType: [BalanceType.Debit as BalanceTypeValue],
    openingBalanceDate: [''],
    isActive: [true],
  });

  constructor() {
    this.loadLookups();
    effect(() => {
      if (this.isCreate()) {
        this.form.controls.isActive.disable({ emitEvent: false });
      }
    });
    effect(() => {
      const d = this.detail();
      if (d && !this.isCreate()) {
        this.applyDetail(d);
      }
    });
    this.form.controls.partnerType.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((type) => {
        const partnerType = Number(type) as PartnerTypeValue;
        this.partnerTypeSelection.set(partnerType);
        this.form.controls.openingBalanceType.setValue(defaultOpeningBalanceTypeForPartner(partnerType), {
          emitEvent: false,
        });
        const currentParent = this.form.controls.ledgerParentAccountPublicId.value;
        if (
          currentParent &&
          !this.ledgerParentAccounts().some((a) => a.publicId === currentParent)
        ) {
          this.form.controls.ledgerParentAccountPublicId.setValue('');
        }
      });
  }

  patchFromDetail(d: PartnerDetailDto): void {
    this.applyDetail(d);
  }

  private applyDetail(d: PartnerDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.assignedLedgerAccount.set(
      d.ledgerAccountCode || d.ledgerAccountPublicId
        ? { code: d.ledgerAccountCode ?? '—', publicId: d.ledgerAccountPublicId }
        : null,
    );
    this.partnerTypeSelection.set(d.partnerType);
    this.form.patchValue({
      partnerType: d.partnerType,
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      countryPublicId: d.countryPublicId ?? '',
      ledgerCurrencyPublicId: d.ledgerCurrencyPublicId ?? '',
      creditLimit: d.creditLimit,
      openingBalance: partnerBalanceAmount(d),
      openingBalanceType: Number(d.openingBalanceType) as BalanceTypeValue,
      openingBalanceDate: d.openingBalanceDate ?? '',
      isActive: d.isActive,
    });
    this.detailLoaded.emit(d);
  }

  optionLabel(ar: string, en: string): string {
    return bilingualLabel(ar, en, this.lang());
  }

  countryOption(c: CodeLookupItem): string {
    return lookupLabel(c, this.lang());
  }

  accountOption(a: AccountChartRowDto): string {
    return `${a.code} — ${bilingualLabel(a.nameAr, a.nameEn, this.lang())}`;
  }

  trySave(): void {
    if (!this.canSave()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      this.saveFailed.emit('');
      return;
    }
    clearFormValidationReveal(this.showFieldErrors);
    const raw = this.form.getRawValue();
    const payload = {
      partnerType: Number(raw.partnerType) as PartnerTypeValue,
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      countryPublicId: raw.countryPublicId || null,
      ledgerAccountPublicId: this.isCreate()
        ? raw.ledgerParentAccountPublicId || null
        : this.assignedLedgerAccount()?.publicId ?? null,
      ledgerCurrencyPublicId: raw.ledgerCurrencyPublicId || null,
      creditLimit: Number(raw.creditLimit) || 0,
      openingBalance: Number(raw.openingBalance) || 0,
      openingBalanceType: Number(raw.openingBalanceType) as BalanceTypeValue,
      openingBalanceDate: raw.openingBalanceDate?.trim() || null,
    };

    if (this.isCreate()) {
      this.partnersApi
        .create(payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (id) => this.created.emit(id),
          error: (err) => this.saveFailed.emit(resolvePartnerFormError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      return;
    }
    this.partnersApi
      .update(pid, { ...payload, isActive: raw.isActive })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.saved.emit(),
        error: (err) => this.saveFailed.emit(resolvePartnerFormError(err, this.i18n)),
      });
  }

  private loadLookups(): void {
    this.countriesApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.countries.set(items) });
    this.accountsApi
      .getChart(false)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.chartAccounts.set(items) });
    this.currenciesApi
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (items) => this.currencies.set(items) });
  }
}
