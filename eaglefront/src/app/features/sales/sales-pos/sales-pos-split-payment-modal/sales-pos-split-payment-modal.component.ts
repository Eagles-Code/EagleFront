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
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, map, of, switchMap } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { OrganizationService } from '../../../../core/organizations/organization.service';
import { AccountingSettingsService } from '../../../../core/accounting/accounting-settings.service';
import {
  SalesInvoicePaymentMethod,
  type SalesInvoicePaymentMethodValue,
} from '../../../../core/sales/sales-invoice.model';
import type { SalesInvoicePaymentSplitInput } from '../../../../core/sales/sales-invoice.model';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import { BankAccountsLookupService } from '../../../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../../../core/treasury/electronic-wallets-lookup.service';
import {
  usesBankPayment,
  usesChequePayment,
  usesSafePayment,
  usesWalletPayment,
  requiresPaymentReference,
  resolveDefaultBankPublicId,
  resolveDefaultWalletPublicId,
} from '../../../../core/treasury/payment-method.util';
import type { SafeLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { BankAccountLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { ElectronicWalletLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { AccountingSettingDetailDto } from '../../../../core/models/accounting-setting.model';

@Component({
  selector: 'app-sales-pos-split-payment-modal',
  imports: [ReactiveFormsModule, TranslatePipe, DecimalPipe, FormFieldFooterComponent,
    CurrencyAmountPipe,
  ],
  templateUrl: './sales-pos-split-payment-modal.component.html',
  styleUrl: './sales-pos-split-payment-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesPosSplitPaymentModalComponent {
  readonly netTotal = input.required<number>();
  readonly currencyCode = input.required<string>();
  readonly branchPublicId = input.required<string>();
  readonly busy = input(false);
  readonly defaultPaymentMethod = input<SalesInvoicePaymentMethodValue>(SalesInvoicePaymentMethod.Cash);
  readonly defaultPaymentReferenceNo = input('');
  readonly defaultElectronicWalletPublicId = input('');

  readonly cancelled = output<void>();
  readonly confirmed = output<SalesInvoicePaymentSplitInput[]>();

  protected readonly SalesInvoicePaymentMethod = SalesInvoicePaymentMethod;
  protected readonly Math = Math;

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);
  private readonly orgApi = inject(OrganizationService);
  private readonly settingsApi = inject(AccountingSettingsService);

  protected readonly safesLoading = signal(false);
  protected readonly banksLoading = signal(false);
  protected readonly walletsLoading = signal(false);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);
  protected readonly splitMethods = signal<SalesInvoicePaymentMethodValue[]>([
    SalesInvoicePaymentMethod.Cash,
  ]);
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    splits: this.fb.nonNullable.array([this.createSplitRow()]),
  });

  protected readonly distributedTotal = computed(() =>
    this.form.controls.splits.controls.reduce((sum, row) => sum + (Number(row.controls.amount.value) || 0), 0),
  );

  protected readonly remaining = computed(() => this.netTotal() - this.distributedTotal());

  constructor() {
    effect(() => {
      const method = this.defaultPaymentMethod();
      const reference = this.defaultPaymentReferenceNo();
      const walletId = this.defaultElectronicWalletPublicId();
      const total = this.netTotal();
      const first = this.splits.at(0);
      if (!first) return;
      const defaultBank = resolveDefaultBankPublicId(method, this.accountingSettings());
      const defaultWallet = resolveDefaultWalletPublicId(method, this.accountingSettings());
      first.patchValue(
        {
          paymentMethod: method,
          amount: total,
          paymentReferenceNo: reference,
          safePublicId: '',
          bankAccountPublicId: defaultBank ?? '',
          electronicWalletPublicId: usesWalletPayment(method)
            ? walletId || defaultWallet || ''
            : '',
        },
        { emitEvent: false },
      );
      this.syncSplitMethods();
    });

    effect(() => {
      const branchId = this.branchPublicId();
      if (!branchId?.trim()) {
        this.safes.set([]);
        this.banks.set([]);
        this.wallets.set([]);
        return;
      }
      this.safesLoading.set(true);
      this.banksLoading.set(true);
      this.walletsLoading.set(true);
      this.safesApi
        .lookup(branchId)
        .pipe(
          catchError(() => of([] as SafeLedgerLookupDto[])),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (items) => {
            this.safes.set(items);
            this.safesLoading.set(false);
          },
          error: () => this.safesLoading.set(false),
        });
      this.banksApi
        .lookup()
        .pipe(
          catchError(() => of([] as BankAccountLedgerLookupDto[])),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (items) => {
            this.banks.set(items);
            this.banksLoading.set(false);
          },
          error: () => this.banksLoading.set(false),
        });
      this.walletsApi
        .lookup()
        .pipe(
          catchError(() => of([] as ElectronicWalletLedgerLookupDto[])),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (items) => {
            this.wallets.set(items);
            this.walletsLoading.set(false);
          },
          error: () => this.walletsLoading.set(false),
        });
      this.orgApi
        .getLookup()
        .pipe(
          map((orgs) => orgs[0]?.publicId ?? ''),
          switchMap((orgId) =>
            orgId
              ? this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null)))
              : of(null),
          ),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((settings) => this.accountingSettings.set(settings));
    });
  }

  protected get splits(): FormArray<ReturnType<typeof this.createSplitRow>> {
    return this.form.controls.splits;
  }

  protected isCash(method: SalesInvoicePaymentMethodValue): boolean {
    return method === SalesInvoicePaymentMethod.Cash;
  }

  protected isCard(method: SalesInvoicePaymentMethodValue): boolean {
    return method === SalesInvoicePaymentMethod.Card;
  }

  protected isCheque(method: SalesInvoicePaymentMethodValue): boolean {
    return method === SalesInvoicePaymentMethod.Cheque;
  }

  protected usesSafe(method: SalesInvoicePaymentMethodValue): boolean {
    return usesSafePayment(method);
  }

  protected usesBank(method: SalesInvoicePaymentMethodValue): boolean {
    return usesBankPayment(method);
  }

  protected usesCheque(method: SalesInvoicePaymentMethodValue): boolean {
    return usesChequePayment(method);
  }

  protected usesWallet(method: SalesInvoicePaymentMethodValue): boolean {
    return usesWalletPayment(method);
  }

  protected requiresReference(method: SalesInvoicePaymentMethodValue): boolean {
    return requiresPaymentReference(method);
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

  protected addSplit(): void {
    this.splits.push(this.createSplitRow());
    this.syncSplitMethods();
  }

  protected removeSplit(index: number): void {
    if (this.splits.length <= 1) return;
    this.splits.removeAt(index);
    this.syncSplitMethods();
  }

  protected onSplitMethodChange(index: number, rawMethod: string | number): void {
    const method = Number(rawMethod) as SalesInvoicePaymentMethodValue;
    const row = this.splits.at(index);
    const defaultBank = resolveDefaultBankPublicId(method, this.accountingSettings());
    const defaultWallet =
      this.defaultElectronicWalletPublicId().trim() ||
      resolveDefaultWalletPublicId(method, this.accountingSettings()) ||
      '';
    row.patchValue({
      paymentMethod: method,
      safePublicId: '',
      bankAccountPublicId: defaultBank ?? '',
      electronicWalletPublicId: usesWalletPayment(method) ? defaultWallet : '',
      paymentReferenceNo: '',
    });
    this.syncSplitMethods();
  }

  protected splitMethodAt(index: number): SalesInvoicePaymentMethodValue {
    return this.splitMethods()[index] ?? SalesInvoicePaymentMethod.Cash;
  }

  private syncSplitMethods(): void {
    this.splitMethods.set(this.splits.controls.map((row) => row.controls.paymentMethod.value));
  }

  protected fillRemaining(index: number): void {
    const remaining = this.remaining();
    if (remaining <= 0) return;
    const row = this.splits.at(index);
    const current = Number(row.controls.amount.value) || 0;
    row.controls.amount.setValue(Math.round((current + remaining) * 100) / 100);
  }

  protected dismiss(): void {
    this.cancelled.emit();
  }

  protected confirm(): void {
    this.showFieldErrors.set(true);
    if (Math.abs(this.remaining()) > 0.009) {
      return;
    }
    let invalid = false;
    const result: SalesInvoicePaymentSplitInput[] = [];
    for (const row of this.splits.controls) {
      if (row.invalid) {
        row.markAllAsTouched();
        invalid = true;
        continue;
      }
      const method = Number(row.controls.paymentMethod.value) as SalesInvoicePaymentMethodValue;
      const amount = row.controls.amount.value;
      const safeId = row.controls.safePublicId.value.trim() || null;
      const bankId = row.controls.bankAccountPublicId.value.trim() || null;
      const walletId = row.controls.electronicWalletPublicId.value.trim() || null;
      const ref = row.controls.paymentReferenceNo.value.trim() || null;
      if (this.usesSafe(method) && !safeId) {
        row.controls.safePublicId.setErrors({ required: true });
        invalid = true;
        continue;
      }
      if (this.usesWallet(method) && !walletId) {
        row.controls.electronicWalletPublicId.setErrors({ required: true });
        invalid = true;
        continue;
      }
      if ((this.usesBank(method) || this.usesCheque(method)) && !bankId) {
        row.controls.bankAccountPublicId.setErrors({ required: true });
        invalid = true;
        continue;
      }
      if (this.requiresReference(method) && !ref) {
        row.controls.paymentReferenceNo.setErrors({ required: true });
        invalid = true;
        continue;
      }
      result.push({
        paymentMethod: method,
        amount,
        safePublicId: this.usesSafe(method) ? safeId : null,
        bankAccountPublicId:
          this.usesBank(method) || this.usesCheque(method) ? bankId : null,
        electronicWalletPublicId: this.usesWallet(method) ? walletId : null,
        paymentReferenceNo: ref,
      });
    }
    if (invalid || result.length === 0) return;
    this.confirmed.emit(result);
  }

  private createSplitRow() {
    return this.fb.nonNullable.group({
      paymentMethod: [SalesInvoicePaymentMethod.Cash as SalesInvoicePaymentMethodValue, Validators.required],
      amount: [0, [Validators.required, Validators.min(0.01)]],
      safePublicId: [''],
      bankAccountPublicId: [''],
      electronicWalletPublicId: [''],
      paymentReferenceNo: [''],
    });
  }
}
