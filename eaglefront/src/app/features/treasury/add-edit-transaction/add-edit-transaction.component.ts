import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, forkJoin, map, of, switchMap, tap, type Observable } from 'rxjs';
import { HttpClient } from '@angular/common/http';
import { ReportCurrencyService } from '../../accounting-reports/report-currency.service';
import { AccountingSettingsService } from '../../../core/accounting/accounting-settings.service';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { downloadDocumentAttachment } from '../../../core/document-attachment/document-attachment-actions.util';
import {
  DocumentAttachmentsSectionComponent,
  type DocumentAttachmentItem,
} from '../../../core/document-attachment/document-attachments-section.component';
import { TransactionPrintService } from '../../../core/treasury/transaction-print.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountingSettingDetailDto } from '../../../core/models/accounting-setting.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import { DocumentStatus } from '../../../core/models/expense.model';
import { PartnerType, type PartnerLookupItem } from '../../../core/models/partner.model';
import type {
  TransactionAttachmentDto,
  TransactionDetailDto,
} from '../../../core/models/transaction.model';
import {
  inferPartnerRoleFromDetail,
  inferUiTabFromDetail,
  resolveApiTransactionType,
  resolveTransactionError,
  type TransactionUiTab as UiTab,
} from '../transaction.util';
import {
  inferTransferKindFromDetail,
  mapTransferFormToInstruments,
  resolveApiTransactionTypeFromTransfer,
  transferFormFromDetail,
  validateTransferForm,
  type TransferKind,
} from '../transfer.util';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { OrganizationService } from '../../../core/organizations/organization.service';
import { PartnersService } from '../../../core/partners/partners.service';
import {
  PaymentMethod,
  type PaymentMethodValue,
  requiresMandatoryPaymentReference,
  sortWithDefaultFirst,
  usesBankPayment,
  usesChequePayment,
  usesSafePayment,
  usesWalletPayment,
} from '../../../core/treasury/payment-method.util';
import {
  TRANSACTION_PERMISSIONS,
  authHasTransactionPermission,
} from '../../../core/treasury/transactions-permissions';
import { TransactionsService } from '../../../core/treasury/transactions.service';
import type { TreasuryCashReconciliationItemDto } from '../../../core/models/transaction.model';
import { PaymentMethodFieldsComponent } from '../shared/payment-method-fields/payment-method-fields.component';
import { TransferInstrumentFieldsComponent } from '../shared/transfer-instrument-fields/transfer-instrument-fields.component';
import { formatMoney } from '../../partners/partner.util';

@Component({
  selector: 'app-add-edit-transaction',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    FormFieldFooterComponent,
    PaymentMethodFieldsComponent,
    TransferInstrumentFieldsComponent,
    DocumentAttachmentsSectionComponent,
  
    AppDateInputComponent,
  ],
  templateUrl: './add-edit-transaction.component.html',
  styleUrl: './add-edit-transaction.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditTransactionComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(TransactionsService);
  private readonly http = inject(HttpClient);
  private readonly transactionPrint = inject(TransactionPrintService);
  private readonly partnersApi = inject(PartnersService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);
  private readonly reportCurrency = inject(ReportCurrencyService);

  protected readonly shouldShowFieldError = shouldShowFieldError;
  protected readonly uiTabs: UiTab[] = ['receipt', 'payment', 'transfer', 'adjustment'];

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly uploading = signal(false);
  protected readonly showFieldErrors = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly detail = signal<TransactionDetailDto | null>(null);
  protected readonly attachments = signal<TransactionAttachmentDto[]>([]);
  protected readonly pendingFiles = signal<File[]>([]);
  protected readonly printAfterSave = signal(false);
  protected readonly attachmentDownloadBusyId = signal<string | null>(null);
  protected readonly partners = signal<PartnerLookupItem[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);
  protected readonly branchPublicId = signal('');
  protected readonly currencyPublicId = signal('');
  protected readonly activeTab = signal<UiTab | null>(null);
  protected readonly partnerRole = signal<'customer' | 'supplier'>('customer');
  protected readonly instrumentBalance = signal<number | null>(null);

  protected readonly isReadOnly = computed(() => {
    const d = this.detail();
    return !!d && d.status !== DocumentStatus.Draft;
  });

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    transactionDate: [new Date().toISOString().slice(0, 10), Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    currencyPublicId: ['', Validators.required],
    exchangeRate: [1, [Validators.required, Validators.min(0.0001)]],
    partnerPublicId: [''],
    notes: [''],
  });

  protected readonly paymentForm = this.fb.nonNullable.group({
    paymentMethod: [PaymentMethod.Cash as PaymentMethodValue],
    safePublicId: [''],
    bankAccountPublicId: [''],
    electronicWalletPublicId: [''],
    paymentReferenceNo: [''],
  });

  protected readonly transferForm = this.fb.nonNullable.group({
    transferKind: ['safeToBank' as TransferKind],
    fromSafePublicId: [''],
    fromBankPublicId: [''],
    fromWalletPublicId: [''],
    toSafePublicId: [''],
    toBankPublicId: [''],
    toWalletPublicId: [''],
  });

  constructor() {
    effect(() => {
      if (!this.hasSavePermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('addEditTransaction.noPermission'), 'add-edit-transaction-perm-0');
      }
      if (this.isReadOnly()) {
        toastPermissionWarning(this.toast, this.i18n.translate('addEditTransaction.readOnlyPosted'), 'add-edit-transaction-perm-1');
      }
    });

    this.branchPublicId.set(String(this.form.controls.branchPublicId.value ?? '').trim());
    this.currencyPublicId.set(String(this.form.controls.currencyPublicId.value ?? '').trim());
    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => {
        this.branchPublicId.set(String(v ?? '').trim());
        this.loadPartners();
        this.refreshInstrumentBalance();
      });
    this.form.controls.currencyPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => this.currencyPublicId.set(String(v ?? '').trim()));

    this.transferForm.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshInstrumentBalance());

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const pid = params.get('publicId');
      this.publicId.set(pid);
      this.isCreate.set(!pid);
      this.loadPage();
    });
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.create)
      : authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.edit);
  }

  protected hasPrintPermission(): boolean {
    return authHasTransactionPermission(this.auth, TRANSACTION_PERMISSIONS.print);
  }

  protected canSave(): boolean {
    return (
      this.hasSavePermission() &&
      !this.isReadOnly() &&
      !this.saving() &&
      !this.loading() &&
      this.resolveSaveTab() !== null
    );
  }

  protected canUpload(): boolean {
    return this.hasSavePermission() && !this.isReadOnly();
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/treasury/transactions');
  }

  protected setTab(tab: UiTab): void {
    if (this.isReadOnly()) {
      return;
    }
    this.activeTab.set(tab);
    if (tab === 'receipt') {
      this.partnerRole.set('customer');
    } else if (tab === 'payment') {
      this.partnerRole.set('supplier');
    }
  }

  protected setPartnerRole(role: 'customer' | 'supplier'): void {
    this.partnerRole.set(role);
    this.form.controls.partnerPublicId.setValue('');
    this.loadPartners();
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
  }

  protected currencyLabel(c: CodeLookupItem): string {
    const name = this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
    return c.code ? `${name} (${c.code})` : name;
  }

  protected partnerLabel(p: PartnerLookupItem): string {
    return this.i18n.lang() === 'en' ? p.nameEn || p.nameAr : p.nameAr || p.nameEn;
  }

  protected currenciesForSelect(): CodeLookupItem[] {
    return sortWithDefaultFirst(this.currencies(), this.form.controls.currencyPublicId.value);
  }

  protected selectedCurrencyCode(): string {
    const id = String(this.form.controls.currencyPublicId.value ?? '').trim();
    const match = this.currencies().find((c) => c.publicId === id);
    return match?.code?.trim() || '—';
  }

  protected tabIcon(tab: UiTab): string {
    switch (tab) {
      case 'receipt':
        return 'call_received';
      case 'payment':
        return 'call_made';
      case 'transfer':
        return 'swap_horiz';
      case 'adjustment':
        return 'balance';
    }
  }

  protected attachmentItems(): DocumentAttachmentItem[] {
    return this.attachments().map((a) => ({
      publicId: a.publicId,
      fileName: a.fileName,
      fileSize: a.fileSize,
      uploadedAt: a.uploadedAt,
    }));
  }

  protected pendingAttachmentItems(): DocumentAttachmentItem[] {
    return this.pendingFiles().map((file, index) => ({
      publicId: `pending-${index}`,
      fileName: file.name,
      fileSize: file.size,
    }));
  }

  protected allAttachmentItems(): DocumentAttachmentItem[] {
    return [...this.pendingAttachmentItems(), ...this.attachmentItems()];
  }

  protected canPrint(): boolean {
    return !!this.publicId() && this.hasPrintPermission();
  }

  protected printTransaction(): void {
    const pid = this.publicId();
    if (!pid || !this.hasPrintPermission()) {
      return;
    }
    const cached = this.detail();
    if (cached?.publicId === pid) {
      this.transactionPrint.preview(cached);
      return;
    }
    this.api
      .getByPublicId(pid)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => this.transactionPrint.preview(detail),
        error: (err: unknown) => this.error.set(resolveTransactionError(err, this.i18n)),
      });
  }

  protected balanceSummary(): { current: string; delta: string; after: string } {
    const amount = Number(this.form.controls.amount.value) || 0;
    const current = this.instrumentBalance();
    const saveTab = this.resolveSaveTab();
    let signed = amount;
    if (saveTab === 'payment') {
      signed = -amount;
    } else if (saveTab === 'transfer') {
      signed = this.isTransferFromSelectedInstrument() ? -amount : amount;
    }
    const after = current !== null ? current + signed : null;
    const fmt = (v: number | null) => (v === null ? '—' : formatMoney(v, this.i18n.lang()));
    return {
      current: fmt(current),
      delta: `${signed >= 0 ? '+' : ''}${formatMoney(signed, this.i18n.lang())}`,
      after: fmt(after),
    };
  }

  protected save(): void {
    if (!this.canSave()) {
      return;
    }
    this.showFieldErrors.set(true);
    revealFormValidationErrors(this.form);
    const saveTab = this.resolveSaveTab();
    if (!saveTab) {
      this.error.set(this.i18n.translate('addEditTransaction.selectTypeRequired'));
      return;
    }
    if (saveTab === 'transfer' && this.activeTab() !== 'transfer') {
      this.activeTab.set('transfer');
    }
    if (this.form.invalid || !this.validateForSaveTab(saveTab)) {
      return;
    }

    const payload = this.buildPayload(saveTab);
    this.saving.set(true);    const save$: Observable<string> = this.isCreate()
      ? this.api.create(payload)
      : this.api.update(this.publicId()!, payload).pipe(map(() => this.publicId()!));

    save$
      .pipe(
        switchMap((id) =>
          this.uploadPendingFiles(id).pipe(
            map(() => id),
            catchError(() => of(id)),
          ),
        ),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (id) => {
          this.success.set(this.i18n.translate('addEditTransaction.saveSuccess'));
          this.afterPersist(id);
        },
        error: (err: unknown) => this.error.set(resolveTransactionError(err, this.i18n)),
      });
  }

  private afterPersist(transactionId: string): void {
    const shouldPrint = this.printAfterSave() && this.hasPrintPermission();
    const finish = (): void => {
      void this.router.navigate(['/app/treasury/transactions', transactionId, 'post']);
    };

    if (!shouldPrint) {
      finish();
      return;
    }

    this.api
      .getByPublicId(transactionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.transactionPrint.preview(detail);
          finish();
        },
        error: () => finish(),
      });
  }

  protected onAttachmentUpload(file: File): void {
    const pid = this.publicId();
    if (!pid) {
      this.pendingFiles.update((list) => [...list, file]);
      return;
    }
    this.uploading.set(true);
    this.api
      .uploadAttachment(pid, file)
      .pipe(finalize(() => this.uploading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadAttachments(pid),
        error: (err: unknown) => this.error.set(resolveTransactionError(err, this.i18n)),
      });
  }

  protected onAttachmentDelete(attachmentPublicId: string): void {
    if (attachmentPublicId.startsWith('pending-')) {
      const index = Number(attachmentPublicId.replace('pending-', ''));
      if (Number.isFinite(index)) {
        this.removePendingAttachment(index);
      }
      return;
    }
    const pid = this.publicId();
    if (!pid) {
      return;
    }
    this.api
      .deleteAttachment(pid, attachmentPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadAttachments(pid),
        error: (err: unknown) => this.error.set(resolveTransactionError(err, this.i18n)),
      });
  }

  protected onAttachmentDownload(item: DocumentAttachmentItem): void {
    const pid = this.publicId();
    if (!pid || item.publicId.startsWith('pending-')) {
      return;
    }
    this.attachmentDownloadBusyId.set(item.publicId);
    downloadDocumentAttachment(this.http, this.api.attachmentDownloadPath(pid, item.publicId), item.fileName)
      .pipe(
        finalize(() => this.attachmentDownloadBusyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (err: unknown) => this.error.set(resolveTransactionError(err, this.i18n)),
      });
  }

  protected removePendingAttachment(index: number): void {
    if (this.isReadOnly()) {
      return;
    }
    this.pendingFiles.update((list) => list.filter((_, i) => i !== index));
  }

  private buildPayload(saveTab: UiTab) {
    const raw = this.form.getRawValue();
    const pay = this.paymentForm.getRawValue();
    const hasPartner = !!raw.partnerPublicId.trim();

    if (saveTab === 'transfer') {
      const transfer = this.transferForm.getRawValue();
      const instruments = mapTransferFormToInstruments(transfer);
      return {
        branchPublicId: raw.branchPublicId,
        transactionType: resolveApiTransactionTypeFromTransfer(transfer.transferKind),
        paymentMethodType: PaymentMethod.BankTransfer,
        transactionDate: `${raw.transactionDate}T12:00:00`,
        amount: Number(raw.amount),
        exchangeRate: Number(raw.exchangeRate) || 1,
        safePublicId: instruments.safePublicId,
        bankAccountPublicId: instruments.bankAccountPublicId,
        electronicWalletPublicId: instruments.electronicWalletPublicId,
        targetSafePublicId: instruments.targetSafePublicId,
        targetBankAccountPublicId: instruments.targetBankAccountPublicId,
        targetElectronicWalletPublicId: instruments.targetElectronicWalletPublicId,
        partnerPublicId: null,
        paymentReferenceNo: null,
        notes: raw.notes.trim() || null,
      };
    }

    const paymentMethod: PaymentMethodValue = pay.paymentMethod;
    return {
      branchPublicId: raw.branchPublicId,
      transactionType: resolveApiTransactionType(saveTab, hasPartner, this.partnerRole()),
      paymentMethodType: paymentMethod,
      transactionDate: `${raw.transactionDate}T12:00:00`,
      amount: Number(raw.amount),
      exchangeRate: Number(raw.exchangeRate) || 1,
      safePublicId: pay.safePublicId.trim() || null,
      bankAccountPublicId: pay.bankAccountPublicId.trim() || null,
      electronicWalletPublicId: usesWalletPayment(paymentMethod)
        ? pay.electronicWalletPublicId.trim() || null
        : null,
      partnerPublicId: hasPartner ? raw.partnerPublicId.trim() : null,
      paymentReferenceNo: pay.paymentReferenceNo.trim() || null,
      notes: raw.notes.trim() || null,
    };
  }

  private validateForSaveTab(saveTab: UiTab): boolean {
    if (saveTab === 'transfer') {
      return validateTransferForm(this.transferForm.getRawValue());
    }
    const pay = this.paymentForm.getRawValue();
    const method = pay.paymentMethod;
    if (usesSafePayment(method) && !pay.safePublicId.trim()) {
      return false;
    }
    if ((usesBankPayment(method) || usesChequePayment(method)) && !pay.bankAccountPublicId.trim()) {
      return false;
    }
    if (usesWalletPayment(method) && !pay.electronicWalletPublicId.trim()) {
      return false;
    }
    if (requiresMandatoryPaymentReference(method) && !pay.paymentReferenceNo.trim()) {
      return false;
    }
    return true;
  }

  /**
   * Resolves the transaction kind to persist. Prefers an explicit tab, but if the user
   * configured a complete transfer form we save as transfer even when another tab is active.
   */
  private resolveSaveTab(): UiTab | null {
    const tab = this.activeTab();
    const transferReady = validateTransferForm(this.transferForm.getRawValue());

    if (tab === 'transfer' || (tab !== 'adjustment' && transferReady)) {
      return 'transfer';
    }
    if (tab === 'adjustment' || tab === 'payment' || tab === 'receipt') {
      return tab;
    }
    return transferReady ? 'transfer' : null;
  }

  private loadPage(): void {
    this.loading.set(true);
    forkJoin({
      branches: this.branchLookup.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
      currencies: this.currencyLookup.getLookup().pipe(
        catchError(() => of([] as CodeLookupItem[])),
        switchMap((list) => this.reportCurrency.prepareDocumentCurrencyContext(list)),
        catchError(() =>
          of({
            currencies: [] as CodeLookupItem[],
            orgDetail: null,
            defaultCurrency: null,
          }),
        ),
      ),
      settings: this.orgApi.getLookup().pipe(
        map((orgs) => orgs[0]?.publicId ?? ''),
        switchMap((orgId) =>
          orgId
            ? this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null)))
            : of(null),
        ),
      ),
    })
      .pipe(
        switchMap(({ branches, currencies: currencyCtx, settings }) => {
          this.branches.set(branches);
          this.currencies.set(currencyCtx.currencies);
          this.accountingSettings.set(settings);
          if (this.isCreate()) {
            this.applyDefaultCurrency(currencyCtx.defaultCurrency);
          }
          const detail$ = this.publicId()
            ? this.api.getByPublicId(this.publicId()!).pipe(catchError(() => of(null)))
            : of(null);
          return detail$;
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((detail) => {
        if (detail) {
          this.applyDetail(detail);
          this.loadAttachments(detail.publicId);
        } else {
          this.loadPartners();
        }
        this.refreshInstrumentBalance();
      });
  }

  private applyDetail(d: TransactionDetailDto): void {
    this.detail.set(d);
    const transferKind = inferTransferKindFromDetail(d);
    const tab = transferKind ? 'transfer' : inferUiTabFromDetail(d.transactionType);
    this.activeTab.set(tab);
    if (transferKind) {
      this.transferForm.patchValue(transferFormFromDetail(d, transferKind), { emitEvent: false });
    } else {
      this.partnerRole.set(inferPartnerRoleFromDetail(d.transactionType));
    }
    this.form.patchValue({
      branchPublicId: d.branchPublicId,
      transactionDate: d.transactionDate.slice(0, 10),
      amount: d.amount,
      currencyPublicId: d.currencyPublicId,
      exchangeRate: d.exchangeRate,
      partnerPublicId: d.partnerPublicId ?? '',
      notes: d.notes ?? '',
    });
    if (tab !== 'transfer') {
      this.paymentForm.patchValue({
        paymentMethod: d.paymentMethodType,
        safePublicId: d.safePublicId ?? '',
        bankAccountPublicId: d.bankAccountPublicId ?? '',
        electronicWalletPublicId: d.electronicWalletPublicId ?? '',
        paymentReferenceNo: d.paymentReferenceNo ?? '',
      });
    }
    this.loadPartners();
  }

  private applyDefaultCurrency(currency: CodeLookupItem | null): void {
    if (!this.isCreate() || !currency) {
      return;
    }
    const current = String(this.form.controls.currencyPublicId.value ?? '').trim();
    if (current) {
      return;
    }
    const id = normalizeGuidString(currency.publicId) || currency.publicId;
    this.form.controls.currencyPublicId.setValue(id, { emitEvent: false });
    this.currencyPublicId.set(id);
  }

  private isTransferFromSelectedInstrument(): boolean {
    const transfer = this.transferForm.getRawValue();
    const instruments = mapTransferFormToInstruments(transfer);
    const pay = this.paymentForm.getRawValue();
    const fromId =
      instruments.safePublicId ??
      instruments.bankAccountPublicId ??
      instruments.electronicWalletPublicId ??
      '';
    const selected =
      pay.safePublicId.trim() || pay.bankAccountPublicId.trim() || pay.electronicWalletPublicId.trim();
    if (selected && fromId) {
      return selected === fromId;
    }
    return ['safeToBank', 'bankToBank', 'safeToWallet', 'walletToBank', 'walletToWallet'].includes(
      transfer.transferKind,
    );
  }

  private loadPartners(): void {
    const role = this.partnerRole();
    const type =
      role === 'customer'
        ? PartnerType.Customer
        : PartnerType.Supplier;
    this.partnersApi
      .lookupParents({ partnerType: type, includeInactive: false })
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.partners.set(list));
  }

  private loadAttachments(publicId: string): void {
    this.api
      .listAttachments(publicId)
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((list) => this.attachments.set(list));
  }

  private uploadPendingFiles(publicId: string): Observable<void> {
    const pending = this.pendingFiles();
    if (!pending.length) {
      return of(void 0);
    }
    return forkJoin(pending.map((f) => this.api.uploadAttachment(publicId, f))).pipe(
      tap(() => this.pendingFiles.set([])),
      map(() => void 0),
    );
  }

  private refreshInstrumentBalance(): void {
    const branchId = this.branchPublicId();
    if (!branchId) {
      this.instrumentBalance.set(null);
      return;
    }
    this.api
      .getCashInstruments(branchId)
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items: TreasuryCashReconciliationItemDto[]) => {
        const saveTab = this.resolveSaveTab();
        let lookupId = '';
        if (saveTab === 'transfer') {
          const transfer = this.transferForm.getRawValue();
          const instruments = mapTransferFormToInstruments(transfer);
          lookupId =
            instruments.safePublicId ??
            instruments.bankAccountPublicId ??
            instruments.electronicWalletPublicId ??
            '';
        } else {
          const pay = this.paymentForm.getRawValue();
          lookupId =
            pay.safePublicId.trim() ||
            pay.bankAccountPublicId.trim() ||
            pay.electronicWalletPublicId.trim();
        }
        const match = items.find((i: TreasuryCashReconciliationItemDto) => i.publicId === lookupId);
        this.instrumentBalance.set(match?.currentBalance ?? null);
      });
  }
}
