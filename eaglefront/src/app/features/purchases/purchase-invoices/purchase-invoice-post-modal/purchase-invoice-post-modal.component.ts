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
import { CurrencyAmountPipe } from '../../../../core/currency';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { AccountingSettingsService } from '../../../../core/accounting/accounting-settings.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { AccountingSettingDetailDto } from '../../../../core/models/accounting-setting.model';
import type { BankAccountLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { SafeLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import { OrganizationService } from '../../../../core/organizations/organization.service';
import {
  PurchaseInvoicePaymentMethod,
  PurchaseSettlementTerms,
  type PurchaseInvoicePaymentMethodValue,
  type PurchaseSettlementTermsValue,
} from '../../../../core/purchases/purchase-invoice.model';
import { BankAccountsLookupService } from '../../../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../../../core/treasury/electronic-wallets-lookup.service';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import {
  usesBankPayment,
  usesChequePayment,
  usesSafePayment,
  usesWalletPayment,
  requiresMandatoryPaymentReference,
  resolveDefaultBankPublicId,
  resolveDefaultWalletPublicId,
} from '../../../../core/treasury/payment-method.util';
import type { ElectronicWalletLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';

export interface PurchaseInvoicePostConfirm {
  paymentMethod: PurchaseInvoicePaymentMethodValue | null;
  paymentSafePublicId: string | null;
  paymentBankAccountPublicId: string | null;
  paymentElectronicWalletPublicId: string | null;
  paymentInstrumentNo: string | null;
}

@Component({
  selector: 'app-purchase-invoice-post-modal',
  imports: [ReactiveFormsModule, TranslatePipe, DecimalPipe, FormFieldFooterComponent,
    CurrencyAmountPipe,
  ],
  templateUrl: './purchase-invoice-post-modal.component.html',
  styleUrl: './purchase-invoice-post-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseInvoicePostModalComponent {
  readonly netTotal = input.required<number>();
  readonly paidAmount = input<number>(0);
  readonly currencyCode = input.required<string>();
  readonly branchPublicId = input.required<string>();
  readonly settlementTerms = input.required<PurchaseSettlementTermsValue>();
  readonly initialPaymentMethod = input<PurchaseInvoicePaymentMethodValue>(PurchaseInvoicePaymentMethod.Cash);
  readonly initialSafeId = input<string | null>(null);
  readonly initialBankId = input<string | null>(null);
  readonly initialInstrumentNo = input<string | null>(null);

  readonly cancelled = output<void>();
  readonly confirmed = output<PurchaseInvoicePostConfirm>();

  protected readonly PurchaseSettlementTerms = PurchaseSettlementTerms;
  protected readonly PurchaseInvoicePaymentMethod = PurchaseInvoicePaymentMethod;

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);

  protected readonly safesLoading = signal(false);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    paymentMethod: [PurchaseInvoicePaymentMethod.Cash as PurchaseInvoicePaymentMethodValue],
    paymentSafePublicId: [''],
    paymentBankAccountPublicId: [''],
    paymentElectronicWalletPublicId: [''],
    paymentInstrumentNo: [''],
  });

  protected readonly requiresPayment = computed(() => {
    const terms = this.settlementTerms();
    const paid = this.paidAmount();
    if (terms === PurchaseSettlementTerms.Cash) {
      return true;
    }
    return paid > 0.0001;
  });

  protected readonly paymentAmount = computed(() => {
    const terms = this.settlementTerms();
    if (terms === PurchaseSettlementTerms.Cash) {
      return this.netTotal();
    }
    return this.paidAmount();
  });

  constructor() {
    effect(() => {
      const branchId = this.branchPublicId();
      const method = this.initialPaymentMethod();
      const settings = this.accountingSettings();
      const defaultBank = resolveDefaultBankPublicId(method, settings);
      const defaultWallet = resolveDefaultWalletPublicId(method, settings);
      this.form.patchValue(
        {
          paymentMethod: method,
          paymentSafePublicId: this.initialSafeId()?.trim() ?? '',
          paymentBankAccountPublicId: this.initialBankId()?.trim() || defaultBank || '',
          paymentElectronicWalletPublicId: defaultWallet ?? '',
          paymentInstrumentNo: this.initialInstrumentNo()?.trim() ?? '',
        },
        { emitEvent: false },
      );
      if (!branchId?.trim()) {
        this.safes.set([]);
        return;
      }
      this.safesLoading.set(true);
      forkJoin({
        safes: this.safesApi.lookup(branchId).pipe(catchError(() => of([] as SafeLedgerLookupDto[]))),
        banks: this.banksApi.lookup().pipe(catchError(() => of([] as BankAccountLedgerLookupDto[]))),
        wallets: this.walletsApi.lookup().pipe(catchError(() => of([] as ElectronicWalletLedgerLookupDto[]))),
        settings: this.orgApi.getLookup().pipe(
          map((orgs) => orgs[0]?.publicId ?? ''),
          switchMap((orgId) =>
            orgId
              ? this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null)))
              : of(null),
          ),
        ),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: ({ safes, banks, wallets, settings }) => {
            this.safes.set(safes);
            this.banks.set(banks);
            this.wallets.set(wallets);
            this.accountingSettings.set(settings);
            this.safesLoading.set(false);
            const bankDefault = resolveDefaultBankPublicId(this.form.controls.paymentMethod.value, settings);
            const walletDefault = resolveDefaultWalletPublicId(this.form.controls.paymentMethod.value, settings);
            if (bankDefault && !this.form.controls.paymentBankAccountPublicId.value.trim()) {
              this.form.controls.paymentBankAccountPublicId.setValue(bankDefault, { emitEvent: false });
            }
            if (walletDefault && !this.form.controls.paymentElectronicWalletPublicId.value.trim()) {
              this.form.controls.paymentElectronicWalletPublicId.setValue(walletDefault, { emitEvent: false });
            }
          },
          error: () => this.safesLoading.set(false),
        });
    });
  }

  protected safeLabel(row: SafeLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected bankLabel(row: BankAccountLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected usesSafe(method: PurchaseInvoicePaymentMethodValue | number): boolean {
    return usesSafePayment(method);
  }

  protected usesBank(method: PurchaseInvoicePaymentMethodValue | number): boolean {
    return usesBankPayment(method);
  }

  protected usesCheque(method: PurchaseInvoicePaymentMethodValue | number): boolean {
    return usesChequePayment(method);
  }

  protected usesWallet(method: PurchaseInvoicePaymentMethodValue | number): boolean {
    return usesWalletPayment(method);
  }

  protected walletLabel(row: ElectronicWalletLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected onPaymentMethodChange(method: PurchaseInvoicePaymentMethodValue): void {
    const defaultBank = resolveDefaultBankPublicId(method, this.accountingSettings());
    const defaultWallet = resolveDefaultWalletPublicId(method, this.accountingSettings());
    this.form.patchValue({
      paymentMethod: method,
      paymentSafePublicId: '',
      paymentBankAccountPublicId: defaultBank ?? '',
      paymentElectronicWalletPublicId: defaultWallet ?? '',
      paymentInstrumentNo: '',
    });
  }

  protected dismiss(): void {
    this.cancelled.emit();
  }

  protected confirm(): void {
    this.showFieldErrors.set(true);
    if (!this.requiresPayment()) {
      this.confirmed.emit({
        paymentMethod: null,
        paymentSafePublicId: null,
        paymentBankAccountPublicId: null,
        paymentElectronicWalletPublicId: null,
        paymentInstrumentNo: null,
      });
      return;
    }

    const method = this.form.controls.paymentMethod.value;
    const safeId = this.form.controls.paymentSafePublicId.value.trim() || null;
    const bankId = this.form.controls.paymentBankAccountPublicId.value.trim() || null;
    const walletId = this.form.controls.paymentElectronicWalletPublicId.value.trim() || null;
    const instrumentNo = this.form.controls.paymentInstrumentNo.value.trim() || null;

    if (this.usesSafe(method) && !safeId) {
      this.form.controls.paymentSafePublicId.markAsTouched();
      this.form.controls.paymentSafePublicId.setErrors({ required: true });
      return;
    }
    if ((this.usesBank(method) || this.usesCheque(method)) && !bankId) {
      this.form.controls.paymentBankAccountPublicId.markAsTouched();
      this.form.controls.paymentBankAccountPublicId.setErrors({ required: true });
      return;
    }
    if (this.usesWallet(method) && !walletId) {
      this.form.controls.paymentElectronicWalletPublicId.markAsTouched();
      this.form.controls.paymentElectronicWalletPublicId.setErrors({ required: true });
      return;
    }
    if (requiresMandatoryPaymentReference(method) && !instrumentNo) {
      this.form.controls.paymentInstrumentNo.markAsTouched();
      this.form.controls.paymentInstrumentNo.setErrors({ required: true });
      return;
    }

    this.confirmed.emit({
      paymentMethod: method,
      paymentSafePublicId: this.usesSafe(method) ? safeId : null,
      paymentBankAccountPublicId: this.usesBank(method) || this.usesCheque(method) ? bankId : null,
      paymentElectronicWalletPublicId: this.usesWallet(method) ? walletId : null,
      paymentInstrumentNo: instrumentNo,
    });
  }
}
