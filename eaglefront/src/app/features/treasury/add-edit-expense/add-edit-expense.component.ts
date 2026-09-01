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
import { revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { AccountingSettingsService } from '../../../core/accounting/accounting-settings.service';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AccountingSettingDetailDto } from '../../../core/models/accounting-setting.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import {
  DocumentStatus,
  ExpensePaymentMethod,
  type ExpenseAttachmentDto,
  type ExpenseCreatePayload,
  type ExpenseDetailDto,
  type ExpensePaymentMethodValue,
} from '../../../core/models/expense.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import type { ExpenseCategoryListItemDto } from '../../../core/models/expense-category.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { OrganizationService } from '../../../core/organizations/organization.service';
import { ExpenseCategoriesService } from '../../../core/treasury/expense-categories.service';
import {
  EXPENSE_PERMISSIONS,
  authHasExpensePermission,
} from '../../../core/treasury/expenses-permissions';
import { ExpensesService } from '../../../core/treasury/expenses.service';
import {
  PaymentMethod,
  requiresMandatoryPaymentReference,
  sortWithDefaultFirst,
  usesBankPayment,
  usesChequePayment,
  usesSafePayment,
  usesWalletPayment,
  type PaymentMethodValue,
} from '../../../core/treasury/payment-method.util';
import { ReportCurrencyService } from '../../accounting-reports/report-currency.service';
import { PrintExportFacade } from '../../../core/print-export/services/print-export-facade.service';
import { PaymentMethodFieldsComponent } from '../shared/payment-method-fields/payment-method-fields.component';
import { buildExpensePrintDocument } from '../expense-print.util';
import { canPostExpense, resolveExpenseError } from '../expense.util';
import { formatMoney } from '../../partners/partner.util';

@Component({
  selector: 'app-add-edit-expense',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent, PaymentMethodFieldsComponent,
    AppDateInputComponent,
  ],
  templateUrl: './add-edit-expense.component.html',
  styleUrl: './add-edit-expense.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditExpenseComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ExpensesService);
  private readonly categoriesApi = inject(ExpenseCategoriesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly orgApi = inject(OrganizationService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly printExport = inject(PrintExportFacade);

  protected readonly shouldShowFieldError = shouldShowFieldError;
  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly posting = signal(false);
  protected readonly uploading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly showPaymentFieldErrors = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly detail = signal<ExpenseDetailDto | null>(null);
  protected readonly attachments = signal<ExpenseAttachmentDto[]>([]);
  protected readonly pendingAttachments = signal<File[]>([]);
  protected readonly printAfterSave = signal(false);
  protected readonly paymentDraftLoaded = signal(false);
  protected readonly branchPublicId = signal('');
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly categories = signal<ExpenseCategoryListItemDto[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);

  protected readonly titleKey = computed(() =>
    this.isCreate() ? 'expenseForm.titleCreate' : 'expenseForm.titleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'expenseForm.breadcrumbCreate' : 'expenseForm.breadcrumbEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'expenseForm.pageSubtitleCreate' : 'expenseForm.pageSubtitleEdit',
  );

  protected readonly isReadOnly = computed(() => {
    const d = this.detail();
    return !!d && d.status !== DocumentStatus.Draft;
  });

  protected readonly showPaymentPanel = computed(() => {
    if (!this.hasApprovePermission()) {
      return false;
    }
    if (this.isCreate()) {
      return true;
    }
    const d = this.detail();
    if (d) {
      return canPostExpense(d.status);
    }
    return !!this.publicId();
  });

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', [Validators.required]],
    expenseCategoryPublicId: ['', [Validators.required]],
    currencyPublicId: ['', [Validators.required]],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    exchangeRate: [1, [Validators.required, Validators.min(0.0001)]],
    description: [''],
    costCenterPublicId: [''],
  });

  protected readonly paymentForm = this.fb.nonNullable.group({
    paymentDate: [new Date().toISOString().slice(0, 10)],
    paymentMethod: [ExpensePaymentMethod.Card as ExpensePaymentMethodValue],
    safePublicId: [''],
    bankAccountPublicId: [''],
    electronicWalletPublicId: [''],
    paymentReferenceNo: [''],
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('expenseForm.noPermission'), 'add-edit-expense-perm-0');
      }
      if (this.isReadOnly()) {
        toastPermissionWarning(this.toast, this.i18n.translate('expenseForm.readOnlyPosted'), 'add-edit-expense-perm-1');
      }
    });

    this.branchPublicId.set(String(this.form.controls.branchPublicId.value ?? '').trim());
    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => this.branchPublicId.set(String(value ?? '').trim()));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const pid = params.get('publicId');
      this.publicId.set(pid);
      this.isCreate.set(!pid);
      if (!pid) {
        this.paymentDraftLoaded.set(false);
        this.resetPaymentForm();
      }
      this.loadCatalogsAndMaybeDetail();
    });
  }

  private resetPaymentForm(): void {
    this.paymentForm.reset(
      {
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: ExpensePaymentMethod.Card,
        safePublicId: '',
        bankAccountPublicId: '',
        electronicWalletPublicId: '',
        paymentReferenceNo: '',
      },
      { emitEvent: false },
    );
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.create)
      : authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.edit);
  }

  protected hasApprovePermission(): boolean {
    return authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.approve);
  }

  protected hasPrintPermission(): boolean {
    return authHasExpensePermission(this.auth, EXPENSE_PERMISSIONS.print);
  }

  protected canAccessPage(): boolean {
    return this.hasSavePermission() || this.hasApprovePermission();
  }

  protected canSave(): boolean {
    return (
      this.hasSavePermission() &&
      !this.isReadOnly() &&
      !this.saving() &&
      !this.posting() &&
      !this.catalogLoading() &&
      !this.detailLoading()
    );
  }

  protected canUploadAttachments(): boolean {
    return this.hasSavePermission() && !this.isReadOnly();
  }

  protected canApproveAndPost(): boolean {
    if (this.isCreate() && !this.hasSavePermission()) {
      return false;
    }
    return (
      this.hasApprovePermission() &&
      !this.isReadOnly() &&
      !this.posting() &&
      !this.saving() &&
      !this.catalogLoading() &&
      !this.detailLoading()
    );
  }

  protected showExchangeRate(): boolean {
    return Number(this.form.controls.exchangeRate.value) !== 1;
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/treasury/expenses');
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
  }

  protected currencyLabel(c: CodeLookupItem): string {
    const name = this.i18n.lang() === 'en' ? c.nameEn : c.nameAr;
    return c.code ? `${name} (${c.code})` : name;
  }

  protected currenciesForSelect(): CodeLookupItem[] {
    const defaultId =
      this.reportCurrency.defaultCurrencyPublicId() ||
      normalizeGuidString(this.form.controls.currencyPublicId.value);
    return sortWithDefaultFirst(this.currencies(), defaultId);
  }

  protected categoryLabel(c: ExpenseCategoryListItemDto): string {
    return this.i18n.lang() === 'en' ? c.nameEn || c.nameAr : c.nameAr || c.nameEn;
  }

  protected selectedBranchLabel(): string {
    const id = normalizeGuidString(this.form.controls.branchPublicId.value);
    const row = this.branches().find((b) => normalizeGuidString(b.publicId) === id);
    return row ? this.branchLabel(row) : '';
  }

  protected selectedCategoryLabel(): string {
    const id = normalizeGuidString(this.form.controls.expenseCategoryPublicId.value);
    const row = this.categories().find((c) => normalizeGuidString(c.publicId) === id);
    return row ? this.categoryLabel(row) : '';
  }

  protected totalAmountLabel(): string {
    const amount = Number(this.form.controls.amount.value) || 0;
    const currencyId = normalizeGuidString(this.form.controls.currencyPublicId.value);
    const code =
      this.currencies().find((c) => normalizeGuidString(c.publicId) === currencyId)?.code ??
      this.detail()?.currencyCode ??
      '';
    const formatted = formatMoney(amount, this.i18n.lang());
    return code ? `${formatted} ${code}` : formatted;
  }

  protected journalDebitAmount(): string {
    const amount = Number(this.form.controls.amount.value) || 0;
    if (amount <= 0) {
      return '0.00';
    }
    return formatMoney(amount, this.i18n.lang());
  }

  protected journalCreditAmount(): string {
    return this.journalDebitAmount();
  }

  protected journalCreditLineLabel(): string {
    const method = this.paymentForm.controls.paymentMethod.value as PaymentMethodValue;
    if (usesSafePayment(method)) {
      return this.i18n.translate('expenseForm.journalCreditSafe');
    }
    if (usesWalletPayment(method)) {
      return this.i18n.translate('expenseForm.journalCreditWallet');
    }
    if (usesChequePayment(method)) {
      return this.i18n.translate('expenseForm.journalCreditBank');
    }
    if (usesBankPayment(method)) {
      return this.i18n.translate('expenseForm.journalCreditBank');
    }
    return this.i18n.translate('expenseForm.journalCreditCash');
  }

  protected expectedEntryLabel(): string {
    const d = this.detail();
    if (d?.documentNo) {
      return d.documentNo;
    }
    return this.i18n.translate('expenseForm.expectedEntryAuto');
  }

  protected saveExpense(): void {
    if (!this.canSave()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    this.persistDraft(false);
  }

  protected approveAndPost(): void {
    if (!this.canApproveAndPost()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    if (!this.validatePaymentForm()) {
      return;
    }
    this.persistDraft(true);
  }

  protected onFileSelected(event: Event): void {
    if (!this.canUploadAttachments()) {
      return;
    }
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    if (this.isCreate()) {
      this.pendingAttachments.update((list) => [...list, file]);
      input.value = '';
      return;
    }
    const pid = this.publicId();
    if (!pid) {
      return;
    }
    this.uploading.set(true);
    this.api
      .uploadAttachment(pid, file)
      .pipe(finalize(() => this.uploading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadAttachments(pid),
        error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
      });
    input.value = '';
  }

  protected removePendingAttachment(index: number): void {
    if (this.isReadOnly()) {
      return;
    }
    this.pendingAttachments.update((list) => list.filter((_, i) => i !== index));
  }

  protected deleteAttachment(att: ExpenseAttachmentDto): void {
    const pid = this.publicId();
    if (!pid || this.isReadOnly()) {
      return;
    }
    this.api
      .deleteAttachment(pid, att.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadAttachments(pid),
        error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
      });
  }

  private buildPayload(): ExpenseCreatePayload {
    const raw = this.form.getRawValue();
    const payload: ExpenseCreatePayload = {
      branchPublicId: raw.branchPublicId.trim(),
      expenseCategoryPublicId: raw.expenseCategoryPublicId.trim(),
      currencyPublicId: raw.currencyPublicId.trim(),
      amount: Number(raw.amount),
      exchangeRate: Number(raw.exchangeRate) || 1,
      description: raw.description.trim() || null,
      costCenterPublicId: raw.costCenterPublicId.trim() || null,
    };
    if (this.showPaymentPanel()) {
      const pay = this.paymentForm.getRawValue();
      payload.paymentDate = pay.paymentDate;
      payload.paymentMethod = pay.paymentMethod;
      payload.safePublicId = pay.safePublicId.trim() || null;
      payload.bankAccountPublicId = pay.bankAccountPublicId.trim() || null;
      payload.electronicWalletPublicId = pay.electronicWalletPublicId.trim() || null;
      payload.paymentReferenceNo = pay.paymentReferenceNo.trim() || null;
    }
    return payload;
  }

  private validatePaymentForm(): boolean {
    this.showPaymentFieldErrors.set(true);
    const raw = this.paymentForm.getRawValue();
    const method = raw.paymentMethod;
    const safeId = raw.safePublicId.trim();
    const bankId = raw.bankAccountPublicId.trim();
    const walletId = raw.electronicWalletPublicId.trim();
    const ref = raw.paymentReferenceNo.trim();

    if (usesSafePayment(method) && !safeId) {
      return false;
    }
    if ((usesBankPayment(method) || usesChequePayment(method)) && !bankId) {
      return false;
    }
    if (usesWalletPayment(method) && !walletId) {
      return false;
    }
    if (requiresMandatoryPaymentReference(method) && !ref) {
      return false;
    }
    return true;
  }

  private persistDraft(andPost: boolean): void {
    if (andPost) {
      if (!this.hasApprovePermission()) {
        return;
      }
      if (this.isCreate() && !this.hasSavePermission()) {
        return;
      }
    } else if (!this.hasSavePermission()) {
      return;
    }
    const payload = this.buildPayload();
    this.saving.set(!andPost);
    if (andPost) {
      this.posting.set(true);
    }    const save$: Observable<string> = this.isCreate()
      ? this.api.create(payload)
      : this.api.update(this.publicId()!, payload).pipe(map(() => this.publicId()!));

    save$
      .pipe(
        switchMap((expenseId) =>
          this.uploadPendingAttachments(expenseId).pipe(map(() => expenseId)),
        ),
        switchMap((expenseId) => {
          if (!andPost) {
            return of({ expenseId, posted: false as const });
          }
          const pay = this.paymentForm.getRawValue();
          const method = pay.paymentMethod;
          return this.api
            .post(expenseId, {
              paymentDate: pay.paymentDate,
              paymentMethod: method,
              safePublicId: usesSafePayment(method) ? pay.safePublicId.trim() || null : null,
              bankAccountPublicId:
                usesBankPayment(method) || usesChequePayment(method)
                  ? pay.bankAccountPublicId.trim() || null
                  : null,
              electronicWalletPublicId: usesWalletPayment(method)
                ? pay.electronicWalletPublicId.trim() || null
                : null,
              paymentReferenceNo: pay.paymentReferenceNo.trim() || null,
            })
            .pipe(map(() => ({ expenseId, posted: true as const })));
        }),
        finalize(() => {
          this.saving.set(false);
          this.posting.set(false);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ expenseId, posted }) => {
          if (!posted && !this.isCreate()) {
            this.reloadDetail(expenseId);
          }
          this.afterPersist(expenseId, posted);
        },
        error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
      });
  }

  private reloadDetail(publicId: string): void {
    this.api
      .getByPublicId(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.detail.set(d);
          this.patchFromDetail(d);
        },
      });
  }

  private afterPersist(expenseId: string, posted: boolean): void {
    const shouldPrint = this.printAfterSave() && this.hasPrintPermission();
    const finish = (): void => {
      if (posted) {
        void this.router.navigateByUrl('/app/treasury/expenses');
        return;
      }
      if (this.isCreate()) {
        void this.router.navigate(['/app/treasury/expenses', expenseId, 'edit']);
        return;
      }
      this.success.set(this.i18n.translate('expenseForm.saveSuccess'));
    };

    if (!shouldPrint) {
      finish();
      return;
    }

    this.api
      .getByPublicId(expenseId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.printExpense(detail);
          finish();
        },
        error: () => finish(),
      });
  }

  private printExpense(detail: ExpenseDetailDto): void {
    const docNo = detail.documentNo?.trim() || detail.publicId;
    this.printExport.preview(buildExpensePrintDocument(detail, this.i18n), {
      resourceCode: 'treasury.expense',
      fileName: `expense-${docNo}`,
      documentKind: 'treasury-expense',
    });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);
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
      categories: this.categoriesApi
        .listPaged({ pageNumber: 1, pageSize: 200, includeInactive: false })
        .pipe(catchError(() => of({ items: [] as ExpenseCategoryListItemDto[] }))),
      costCenters: this.costCentersApi.lookup(false).pipe(catchError(() => of([] as CostCenterLookupDto[]))),
      settings: this.orgApi.getLookup().pipe(
        map((orgs) => orgs[0]?.publicId ?? ''),
        switchMap((orgId) =>
          orgId
            ? this.settingsApi.getByOrganization(orgId).pipe(catchError(() => of(null)))
            : of(null),
        ),
      ),
    })
      .pipe(finalize(() => this.catalogLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ branches, currencies: currencyCtx, categories, costCenters, settings }) => {
          this.branches.set(branches);
          this.currencies.set(currencyCtx.currencies);
          this.categories.set(categories.items ?? []);
          this.costCenters.set(costCenters);
          this.accountingSettings.set(settings);
          const pid = this.publicId();
          if (pid) {
            this.loadDetail(pid);
          } else {
            this.detail.set(null);
            this.attachments.set([]);
            this.pendingAttachments.set([]);
            this.applyDefaultCurrency(currencyCtx.defaultCurrency);
          }
        },
        error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
      });
  }

  private loadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.detail.set(d);
          this.patchFromDetail(d);
          this.loadAttachments(publicId);
        },
        error: (err: unknown) => this.error.set(resolveExpenseError(err, this.i18n)),
      });
  }

  private patchFromDetail(d: ExpenseDetailDto): void {
    this.form.patchValue({
      branchPublicId: normalizeGuidString(d.branchPublicId) || d.branchPublicId,
      expenseCategoryPublicId: normalizeGuidString(d.expenseCategoryPublicId) || d.expenseCategoryPublicId,
      currencyPublicId: normalizeGuidString(d.currencyPublicId) || d.currencyPublicId,
      amount: d.amount,
      exchangeRate: d.exchangeRate,
      description: d.description ?? '',
      costCenterPublicId: d.costCenterPublicId
        ? normalizeGuidString(d.costCenterPublicId) || d.costCenterPublicId
        : '',
    });
    this.branchPublicId.set(normalizeGuidString(d.branchPublicId) || d.branchPublicId);

    if (d.paymentMethod != null) {
      this.paymentForm.patchValue(
        {
          paymentDate: d.paymentDate ?? new Date().toISOString().slice(0, 10),
          paymentMethod: d.paymentMethod,
          safePublicId: d.safePublicId ? normalizeGuidString(d.safePublicId) || d.safePublicId : '',
          bankAccountPublicId: d.bankAccountPublicId
            ? normalizeGuidString(d.bankAccountPublicId) || d.bankAccountPublicId
            : '',
          electronicWalletPublicId: d.electronicWalletPublicId
            ? normalizeGuidString(d.electronicWalletPublicId) || d.electronicWalletPublicId
            : '',
          paymentReferenceNo: d.paymentReferenceNo ?? '',
        },
        { emitEvent: false },
      );
      this.paymentDraftLoaded.set(true);
    } else {
      this.paymentDraftLoaded.set(false);
    }

    if (d.status !== DocumentStatus.Draft) {
      this.form.disable({ emitEvent: false });
      this.paymentForm.disable({ emitEvent: false });
    } else {
      this.form.enable({ emitEvent: false });
      this.paymentForm.enable({ emitEvent: false });
    }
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
  }

  private uploadPendingAttachments(expenseId: string): Observable<void> {
    const pending = this.pendingAttachments();
    if (!pending.length) {
      return of(undefined);
    }
    this.uploading.set(true);
    return forkJoin(pending.map((file) => this.api.uploadAttachment(expenseId, file))).pipe(
      tap(() => this.pendingAttachments.set([])),
      map(() => undefined),
      finalize(() => this.uploading.set(false)),
    );
  }

  private loadAttachments(publicId: string): void {
    this.api
      .listAttachments(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.attachments.set(list),
        error: () => this.attachments.set([]),
      });
  }
}
