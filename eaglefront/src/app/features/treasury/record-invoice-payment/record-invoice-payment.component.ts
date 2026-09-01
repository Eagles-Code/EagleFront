import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountingSettingDetailDto } from '../../../core/models/accounting-setting.model';
import type { DocumentAttachmentItem } from '../../../core/document-attachment/document-attachments-section.component';
import { DocumentAttachmentsSectionComponent } from '../../../core/document-attachment/document-attachments-section.component';
import type {
  BankAccountLedgerLookupDto,
  ElectronicWalletLedgerLookupDto,
  SafeLedgerLookupDto,
} from '../../../core/models/ledger-dimension.model';
import type { InvoicePaymentByInvoiceItemDto } from '../../../core/models/invoice-payment.model';
import {
  INVOICE_PAYMENT_PERMISSIONS,
  authHasInvoicePaymentPermission,
} from '../../../core/treasury/invoice-payments-permissions';
import { InvoicePaymentsService } from '../../../core/treasury/invoice-payments.service';
import {
  PaymentMethod,
  type PaymentMethodValue,
  paymentReferenceLabelKey,
  requiresPaymentReference,
  resolveDefaultBankPublicId,
  resolveDefaultSafePublicId,
  resolveDefaultWalletPublicId,
  usesBankPayment,
  usesChequePayment,
  usesSafePayment,
  usesWalletPayment,
} from '../../../core/treasury/payment-method.util';
import { SafesLookupService } from '../../../core/treasury/safes-lookup.service';
import { BankAccountsLookupService } from '../../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../../core/treasury/electronic-wallets-lookup.service';
import { AccountingSettingsService } from '../../../core/accounting/accounting-settings.service';
import { OrganizationService } from '../../../core/organizations/organization.service';
import { SalesInvoicesService } from '../../../core/sales/sales-invoices.service';
import { PurchaseInvoicesService } from '../../../core/purchases/purchase-invoices.service';
import type { SalesInvoiceDetailDto } from '../../../core/sales/sales-invoice.model';
import type { PurchaseInvoiceDetailDto } from '../../../core/purchases/purchase-invoice.model';
import { DocumentStatus as SalesDocumentStatus } from '../../../core/sales/sales-invoice.model';
import { DocumentStatus as PurchaseDocumentStatus } from '../../../core/purchases/purchase-invoice.model';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import {
  formatInvoicePaymentDate,
  paymentMethodIcon,
  paymentMethodLabelKey,
  resolveInvoicePaymentError,
  roundMoney,
} from '../invoice-payment.util';

type InvoiceDetail = SalesInvoiceDetailDto | PurchaseInvoiceDetailDto;
type InstrumentLookup = SafeLedgerLookupDto | BankAccountLedgerLookupDto | ElectronicWalletLedgerLookupDto;

@Component({
  selector: 'app-record-invoice-payment',
  imports: [ReactiveFormsModule, TranslatePipe, DecimalPipe, DocumentAttachmentsSectionComponent],
  templateUrl: './record-invoice-payment.component.html',
  styleUrl: './record-invoice-payment.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordInvoicePaymentComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly PaymentMethod = PaymentMethod;
  protected readonly paymentMethodLabelKey = paymentMethodLabelKey;
  protected readonly paymentMethodIcon = paymentMethodIcon;
  protected readonly formatInvoicePaymentDate = formatInvoicePaymentDate;
  protected readonly paymentMethods: PaymentMethodValue[] = [
    PaymentMethod.Cash,
    PaymentMethod.BankTransfer,
    PaymentMethod.Card,
    PaymentMethod.Instapay,
    PaymentMethod.Wallet,
    PaymentMethod.Cheque,
  ];

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly auth = inject(AuthService);
  private readonly paymentsApi = inject(InvoicePaymentsService);
  private readonly salesApi = inject(SalesInvoicesService);
  private readonly purchasesApi = inject(PurchaseInvoicesService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly invoiceKind = signal<'sales' | 'purchase'>('sales');
  protected readonly detail = signal<InvoiceDetail | null>(null);
  protected readonly history = signal<InvoicePaymentByInvoiceItemDto[]>([]);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);
  protected readonly attachments = signal<DocumentAttachmentItem[]>([]);
  protected readonly uploadBusy = signal(false);
  protected readonly payFullRemaining = signal(false);
  private readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);

  private readonly pendingFiles = signal<File[]>([]);
  private journalEntryPublicId: string | null = null;

  protected readonly splits = this.fb.array([this.createSplitGroup(PaymentMethod.Cash, 0)]);

  protected readonly form = this.fb.group({
    notes: [''],
  });

  protected readonly distributedTotal = computed(() =>
    roundMoney(this.splits.controls.reduce((sum, ctrl) => sum + (Number(ctrl.controls.amount.value) || 0), 0)),
  );

  protected readonly remainingAmount = computed(() => this.detail()?.remainingAmount ?? 0);
  protected readonly paidAmount = computed(() => this.detail()?.paidAmount ?? 0);
  protected readonly invoiceTotal = computed(() => this.detail()?.netTotal ?? 0);

  protected readonly projectedRemaining = computed(() =>
    roundMoney(Math.max(0, this.remainingAmount() - this.distributedTotal())),
  );

  protected readonly paymentProgress = computed(() => {
    const total = this.invoiceTotal();
    if (total <= 0) return 0;
    const paidAfter = this.paidAmount() + this.distributedTotal();
    return Math.min(100, Math.round((paidAfter / total) * 100));
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const invoicePublicId = params.get('invoicePublicId') ?? '';
      const kind = this.route.snapshot.url.some((s) => s.path === 'purchases') ? 'purchase' : 'sales';
      this.invoiceKind.set(kind);
      this.load(invoicePublicId, kind);
    });
  }

  protected hasCreatePermission(): boolean {
    return authHasInvoicePaymentPermission(this.auth, INVOICE_PAYMENT_PERMISSIONS.create);
  }

  protected usesSafe(method: PaymentMethodValue): boolean {
    return usesSafePayment(method);
  }

  protected usesBankAccount(method: PaymentMethodValue): boolean {
    return usesBankPayment(method) || usesChequePayment(method) || method === PaymentMethod.BankTransfer;
  }

  protected usesWallet(method: PaymentMethodValue): boolean {
    return usesWalletPayment(method);
  }

  protected showsReference(method: PaymentMethodValue): boolean {
    return requiresPaymentReference(method);
  }

  protected referenceLabel(method: PaymentMethodValue): string {
    return paymentReferenceLabelKey(method);
  }

  protected bankFieldLabel(method: PaymentMethodValue): string {
    return usesChequePayment(method) ? 'paymentMethod.chequeBank' : 'paymentMethod.bank';
  }

  protected instrumentLabel(row: InstrumentLookup): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected money(value: number, code?: string): string {
    return this.currencyFormat.format(value, code?.trim() || undefined);
  }

  protected formatAmountOnly(value: number): string {
    return this.currencyFormat.formatAmount(value);
  }

  protected partnerName(d: InvoiceDetail): string {
    const ar = 'customerNameAr' in d ? d.customerNameAr : d.supplierNameAr;
    const en = 'customerNameEn' in d ? d.customerNameEn : d.supplierNameEn;
    return this.i18n.lang() === 'ar' ? ar || en || '—' : en || ar || '—';
  }

  protected addSplit(): void {
    const group = this.createSplitGroup(PaymentMethod.Cash, 0);
    this.splits.push(group);
    this.applySplitDefaults(this.splits.length - 1, PaymentMethod.Cash, true);
  }

  protected removeSplit(index: number): void {
    if (this.splits.length <= 1) return;
    this.splits.removeAt(index);
  }

  protected onMethodChange(index: number, method: number | string): void {
    const normalized = Number(method) as PaymentMethodValue;
    const group = this.splits.at(index);
    group.patchValue({
      paymentMethod: normalized,
      safePublicId: '',
      bankAccountPublicId: '',
      electronicWalletPublicId: '',
      paymentReferenceNo: '',
    });
    this.applySplitDefaults(index, normalized, true);
  }

  protected onPayFullRemainingChange(checked: boolean): void {
    this.payFullRemaining.set(checked);
    if (!checked) return;
    while (this.splits.length > 1) this.splits.removeAt(this.splits.length - 1);
    this.splits.at(0).patchValue({ amount: this.remainingAmount() });
  }

  protected onAttachmentUpload(file: File): void {
    if (this.journalEntryPublicId) {
      this.uploadBusy.set(true);
      this.paymentsApi
        .uploadAttachment(this.journalEntryPublicId, file)
        .pipe(
          finalize(() => this.uploadBusy.set(false)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (att) => this.attachments.update((list) => [...list, att]),
          error: (err) => this.error.set(resolveInvoicePaymentError(err, this.i18n)),
        });
      return;
    }
    this.pendingFiles.update((files) => [...files, file]);
    this.attachments.update((list) => [
      ...list,
      { publicId: `pending-${list.length}`, fileName: file.name, fileSize: file.size },
    ]);
  }

  protected onAttachmentDelete(publicId: string): void {
    if (publicId.startsWith('pending-')) {
      const index = Number(publicId.replace('pending-', ''));
      this.pendingFiles.update((files) => files.filter((_, i) => i !== index));
      this.attachments.update((list) => list.filter((a) => a.publicId !== publicId));
      return;
    }
    if (!this.journalEntryPublicId) return;
    this.paymentsApi.deleteAttachment(this.journalEntryPublicId, publicId).subscribe({
      next: () => this.attachments.update((list) => list.filter((a) => a.publicId !== publicId)),
      error: (err) => this.error.set(resolveInvoicePaymentError(err, this.i18n)),
    });
  }

  protected splitMethodAt(index: number): PaymentMethodValue {
    return Number(this.splits.at(index).controls.paymentMethod.value) as PaymentMethodValue;
  }

  protected cancel(): void {
    void this.router.navigate(['/app/treasury/invoice-payments']);
  }

  protected confirm(): void {
    if (!this.hasCreatePermission()) return;
    const d = this.detail();
    if (!d) return;
    if (this.distributedTotal() < 0.01) {
      this.error.set(this.i18n.translate('recordInvoicePayment.errorAmountRequired'));
      return;
    }
    if (this.distributedTotal() > this.remainingAmount() + 0.02) {
      this.error.set(this.i18n.translate('recordInvoicePayment.errorExceedsRemaining'));
      return;
    }

    const payload = {
      splits: this.splits.controls.map((ctrl) => ({
        amount: Number(ctrl.controls.amount.value) || 0,
        paymentMethod: Number(ctrl.controls.paymentMethod.value) as PaymentMethodValue,
        safePublicId: ctrl.controls.safePublicId.value || null,
        bankAccountPublicId: ctrl.controls.bankAccountPublicId.value || null,
        electronicWalletPublicId: ctrl.controls.electronicWalletPublicId.value || null,
        paymentReferenceNo: ctrl.controls.paymentReferenceNo.value || null,
      })),
      notes: this.form.controls.notes.value,
    };

    this.saving.set(true);
    const request$ =
      this.invoiceKind() === 'sales'
        ? this.paymentsApi.recordSales(d.publicId, payload)
        : this.paymentsApi.recordPurchase(d.publicId, payload);

    request$
      .pipe(
        switchMap((result) => {
          this.journalEntryPublicId = result.journalEntryPublicId;
          const files = this.pendingFiles();
          if (!files.length || !result.journalEntryPublicId) return of(result);
          return forkJoin(
            files.map((file) => this.paymentsApi.uploadAttachment(result.journalEntryPublicId, file)),
          ).pipe(switchMap(() => of(result)));
        }),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => void this.router.navigate(['/app/treasury/invoice-payments']),
        error: (err) => this.error.set(resolveInvoicePaymentError(err, this.i18n)),
      });
  }

  private load(invoicePublicId: string, kind: 'sales' | 'purchase'): void {
    this.loading.set(true);
    this.detail.set(null);
    const detail$ =
      kind === 'sales'
        ? this.salesApi.getByPublicId(invoicePublicId)
        : this.purchasesApi.getByPublicId(invoicePublicId);

    forkJoin({
      detail: detail$,
      history: this.paymentsApi.byInvoice(invoicePublicId).pipe(catchError(() => of([]))),
    })
      .pipe(
        switchMap(({ detail, history }) => {
          const posted =
            kind === 'sales'
              ? detail.status === SalesDocumentStatus.Posted
              : detail.status === PurchaseDocumentStatus.Posted;
          if (!posted || detail.remainingAmount < 0.01) {
            this.error.set(this.i18n.translate('recordInvoicePayment.errorInvalidInvoice'));
            return of(null);
          }
          this.detail.set(detail);
          this.history.set(history);
          const branchPublicId = detail.branchPublicId;
          return forkJoin({
            safes: this.safesApi.lookup(branchPublicId).pipe(catchError(() => of([] as SafeLedgerLookupDto[]))),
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
          });
        }),
        catchError((err) => {
          this.error.set(resolveInvoicePaymentError(err, this.i18n));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (!result) return;
        this.safes.set(result.safes);
        this.banks.set(result.banks);
        this.wallets.set(result.wallets);
        this.accountingSettings.set(result.settings);
        const method = PaymentMethod.Cash;
        this.splits.at(0).patchValue({ amount: this.remainingAmount(), paymentMethod: method });
        this.applySplitDefaults(0, method, true);
      });
  }

  private applySplitDefaults(index: number, method: PaymentMethodValue, force: boolean): void {
    const group = this.splits.at(index);
    const settings = this.accountingSettings();
    const patch: Partial<{
      safePublicId: string;
      bankAccountPublicId: string;
      electronicWalletPublicId: string;
    }> = {};

    if (usesSafePayment(method)) {
      const safeId =
        resolveDefaultSafePublicId(method, this.safes()) ?? this.safes()[0]?.publicId ?? '';
      if (force || !String(group.controls.safePublicId.value ?? '').trim()) {
        patch.safePublicId = safeId;
      }
    } else if (usesWalletPayment(method)) {
      const walletId =
        resolveDefaultWalletPublicId(method, settings) ?? this.wallets()[0]?.publicId ?? '';
      if (force || !String(group.controls.electronicWalletPublicId.value ?? '').trim()) {
        patch.electronicWalletPublicId = walletId;
      }
    } else if (this.usesBankAccount(method)) {
      let bankId = resolveDefaultBankPublicId(method, settings) ?? '';
      if (!bankId && method === PaymentMethod.BankTransfer) {
        bankId = this.banks()[0]?.publicId ?? '';
      }
      if (force || !String(group.controls.bankAccountPublicId.value ?? '').trim()) {
        patch.bankAccountPublicId = bankId;
      }
    }

    if (Object.keys(patch).length > 0) {
      group.patchValue(patch);
    }
  }

  private createSplitGroup(method: PaymentMethodValue, amount: number) {
    return this.fb.group({
      amount: [amount, [Validators.required, Validators.min(0.0001)]],
      paymentMethod: [method, Validators.required],
      safePublicId: [''],
      bankAccountPublicId: [''],
      electronicWalletPublicId: [''],
      paymentReferenceNo: [''],
    });
  }
}
