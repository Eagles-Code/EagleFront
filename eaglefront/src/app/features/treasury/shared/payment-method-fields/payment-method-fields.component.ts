import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { AccountingSettingDetailDto } from '../../../../core/models/accounting-setting.model';
import type { BankAccountLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { ElectronicWalletLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { SafeLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import { BankAccountsLookupService } from '../../../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../../../core/treasury/electronic-wallets-lookup.service';
import {
  PaymentMethod,
  type PaymentMethodValue,
  paymentReferenceLabelKey,
  requiresMandatoryPaymentReference,
  requiresPaymentReference,
  resolveDefaultBankPublicId,
  resolveDefaultSafePublicId,
  resolveDefaultWalletPublicId,
  sortWithDefaultFirst,
  usesBankPayment,
  usesChequePayment,
  usesSafePayment,
  usesWalletPayment,
} from '../../../../core/treasury/payment-method.util';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';

export interface PaymentMethodFormShape {
  paymentMethod: PaymentMethodValue;
  safePublicId: string;
  bankAccountPublicId: string;
  electronicWalletPublicId: string;
  paymentReferenceNo: string;
}

@Component({
  selector: 'app-payment-method-fields',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './payment-method-fields.component.html',
  styleUrl: './payment-method-fields.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaymentMethodFieldsComponent {
  readonly form = input.required<FormGroup>();
  readonly branchPublicId = input('');
  readonly currencyPublicId = input('');
  readonly accountingSettings = input<AccountingSettingDetailDto | null>(null);
  readonly showFieldErrors = input(false);
  /** When false, saved payment values are not overwritten by accounting defaults. */
  readonly autoApplyDefaults = input(true);
  /** `expense` = segment grid matching treasury expense screen design. */
  readonly presentation = input<'default' | 'expense'>('default');

  protected readonly PaymentMethod = PaymentMethod;
  protected readonly paymentMethods: PaymentMethodValue[] = [
    PaymentMethod.Cash,
    PaymentMethod.Cheque,
    PaymentMethod.Card,
    PaymentMethod.Instapay,
    PaymentMethod.Wallet,
  ];

  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);

  protected readonly safesLoading = signal(false);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);

  constructor() {
    effect(() => {
      const branchId = this.branchPublicId();
      if (!branchId?.trim()) {
        this.safes.set([]);
        return;
      }
      this.safesLoading.set(true);
      forkJoin({
        safes: this.safesApi.lookup(branchId).pipe(catchError(() => of([] as SafeLedgerLookupDto[]))),
        banks: this.banksApi.lookup().pipe(catchError(() => of([] as BankAccountLedgerLookupDto[]))),
        wallets: this.walletsApi.lookup().pipe(catchError(() => of([] as ElectronicWalletLedgerLookupDto[]))),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: ({ safes, banks, wallets }) => {
            this.safes.set(safes);
            this.banks.set(banks);
            this.wallets.set(wallets);
            this.safesLoading.set(false);
            if (this.autoApplyDefaults()) {
              const method = this.currentMethod();
              this.applyDefaultsForMethod(method, false);
            }
          },
          error: () => this.safesLoading.set(false),
        });
    });

    effect(() => {
      const settings = this.accountingSettings();
      const branchId = this.branchPublicId();
      if (!settings || !branchId?.trim() || !this.autoApplyDefaults()) {
        return;
      }
      this.applyDefaultsForMethod(this.currentMethod(), false);
    });
  }

  protected methodLabel(method: PaymentMethodValue): string {
    const keys: Record<number, string> = {
      [PaymentMethod.Cash]: 'paymentMethod.cash',
      [PaymentMethod.Card]: 'paymentMethod.card',
      [PaymentMethod.Wallet]: 'paymentMethod.wallet',
      [PaymentMethod.Cheque]: 'paymentMethod.cheque',
      [PaymentMethod.Instapay]: 'paymentMethod.instapay',
    };
    return this.i18n.translate(keys[method] ?? 'paymentMethod.cash');
  }

  protected segmentIcon(method: PaymentMethodValue): string {
    const icons: Record<number, string> = {
      [PaymentMethod.Cash]: 'payments',
      [PaymentMethod.Cheque]: 'stroke_full',
      [PaymentMethod.Card]: 'credit_card',
      [PaymentMethod.Instapay]: 'qr_code_2',
      [PaymentMethod.Wallet]: 'account_balance_wallet',
    };
    return icons[method] ?? 'payments';
  }

  protected referenceLabel(method: PaymentMethodValue): string {
    return this.i18n.translate(paymentReferenceLabelKey(method));
  }

  protected usesSafe(method: PaymentMethodValue): boolean {
    return usesSafePayment(method);
  }

  protected usesBank(method: PaymentMethodValue): boolean {
    return usesBankPayment(method) || usesChequePayment(method);
  }

  protected usesCheque(method: PaymentMethodValue): boolean {
    return usesChequePayment(method);
  }

  protected usesWallet(method: PaymentMethodValue): boolean {
    return usesWalletPayment(method);
  }

  protected showsReference(method: PaymentMethodValue): boolean {
    return requiresPaymentReference(method);
  }

  protected referenceRequired(method: PaymentMethodValue): boolean {
    return requiresMandatoryPaymentReference(method);
  }

  protected onMethodChange(method: PaymentMethodValue): void {
    const fg = this.form();
    fg.patchValue(
      {
        paymentMethod: method,
        paymentReferenceNo: '',
      },
      { emitEvent: false },
    );
    this.applyDefaultsForMethod(method, true);
  }

  protected safesForSelect(): SafeLedgerLookupDto[] {
    const method = this.currentMethod();
    const defaultId = resolveDefaultSafePublicId(method, this.safes());
    return sortWithDefaultFirst(this.safes(), defaultId);
  }

  protected banksForSelect(): BankAccountLedgerLookupDto[] {
    const method = this.currentMethod();
    const defaultId = resolveDefaultBankPublicId(method, this.accountingSettings());
    return sortWithDefaultFirst(this.banks(), defaultId);
  }

  protected walletsForSelect(): ElectronicWalletLedgerLookupDto[] {
    const method = this.currentMethod();
    const defaultId = resolveDefaultWalletPublicId(method, this.accountingSettings());
    return sortWithDefaultFirst(this.wallets(), defaultId);
  }

  protected safeLabel(row: SafeLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected bankLabel(row: BankAccountLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected walletLabel(row: ElectronicWalletLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected currentMethod(): PaymentMethodValue {
    const raw = this.form().controls['paymentMethod']?.value ?? PaymentMethod.Cash;
    const method = typeof raw === 'number' ? raw : Number(raw);
    return (Number.isFinite(method) ? method : PaymentMethod.Cash) as PaymentMethodValue;
  }

  protected isMethodActive(method: PaymentMethodValue): boolean {
    return this.currentMethod() === method;
  }

  protected isExpensePresentation(): boolean {
    return this.presentation() === 'expense';
  }

  protected treasuryAccountLabel(): string {
    const method = this.currentMethod();
    if (usesSafePayment(method)) {
      return this.i18n.translate('paymentMethod.safe');
    }
    if (usesWalletPayment(method)) {
      return this.i18n.translate('paymentMethod.walletAccount');
    }
    return this.i18n.translate('paymentMethod.bank');
  }

  private applyDefaultsForMethod(method: PaymentMethodValue, force: boolean): void {
    const fg = this.form();
    const settings = this.accountingSettings();
    const patch: Partial<PaymentMethodFormShape> = {};

    if (usesSafePayment(method)) {
      const safeDefault = resolveDefaultSafePublicId(method, this.safes());
      if (force || !String(fg.controls['safePublicId']?.value ?? '').trim()) {
        patch.safePublicId = safeDefault ?? '';
      }
      if (force) {
        patch.bankAccountPublicId = '';
        patch.electronicWalletPublicId = '';
      }
    } else if (usesWalletPayment(method)) {
      const walletDefault = resolveDefaultWalletPublicId(method, settings);
      if (force || !String(fg.controls['electronicWalletPublicId']?.value ?? '').trim()) {
        patch.electronicWalletPublicId = walletDefault ?? '';
      }
      if (force) {
        patch.safePublicId = '';
        patch.bankAccountPublicId = '';
      }
    } else if (usesBankPayment(method) || usesChequePayment(method)) {
      const bankDefault = resolveDefaultBankPublicId(method, settings);
      if (force || !String(fg.controls['bankAccountPublicId']?.value ?? '').trim()) {
        patch.bankAccountPublicId = bankDefault ?? '';
      }
      if (force) {
        patch.safePublicId = '';
        patch.electronicWalletPublicId = '';
      }
    }

    if (Object.keys(patch).length > 0) {
      fg.patchValue(patch, { emitEvent: false });
    }
  }
}
