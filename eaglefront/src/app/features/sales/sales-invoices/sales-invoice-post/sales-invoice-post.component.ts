import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { CurrencyAmountPipe } from '../../../../core/currency';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  SalesInvoicePaymentMethod,
  SalesSettlementTerms,
  type SalesInvoiceDetailDto,
  type SalesInvoicePaymentMethodValue,
  type PostSalesInvoicePaymentSplit,
} from '../../../../core/sales/sales-invoice.model';
import {
  authHasSalesInvoiceApprovePermission,
  authHasSalesInvoiceViewPermission,
} from '../../../../core/sales/sales-invoice-permissions';
import { resolveSalesInvoiceError } from '../../../../core/sales/sales-invoice-error.util';
import { SalesInvoicesService } from '../../../../core/sales/sales-invoices.service';
import { SalesPrintService } from '../../../../core/sales/sales-print.service';
import type { SafeLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { BankAccountLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import { BankAccountsLookupService } from '../../../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../../../core/treasury/electronic-wallets-lookup.service';
import { AccountingSettingsService } from '../../../../core/accounting/accounting-settings.service';
import { OrganizationService } from '../../../../core/organizations/organization.service';
import type { AccountingSettingDetailDto } from '../../../../core/models/accounting-setting.model';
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
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import {
  canPostSalesInvoice,
  clearSalesInvoicePostPrefs,
  formatSalesInvoiceDate,
  inferSettlementTerms,
  loadSalesInvoicePostPrefs,
  roundMoney,
  settlementTermsLabelKey,
} from '../sales-invoice.util';

@Component({
  selector: 'app-sales-invoice-post',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe,
    CurrencyAmountPipe,
  ],
  templateUrl: './sales-invoice-post.component.html',
  styleUrls: [
    './sales-invoice-post.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesInvoicePostComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly SalesInvoicePaymentMethod = SalesInvoicePaymentMethod;
  protected readonly SalesSettlementTerms = SalesSettlementTerms;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(SalesInvoicesService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);
  private readonly printService = inject(SalesPrintService);

  protected readonly loading = signal(true);
  protected readonly posting = signal(false);
  protected readonly detail = signal<SalesInvoiceDetailDto | null>(null);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);

  protected readonly splits = this.fb.array([
    this.createSplitGroup(SalesInvoicePaymentMethod.Cash, 0),
  ]);

  protected readonly distributedTotal = computed(() =>
    roundMoney(
      this.splits.controls.reduce((sum, ctrl) => sum + (Number(ctrl.controls.amount.value) || 0), 0),
    ),
  );

  protected readonly paymentDueAtPost = computed(() => {
    const d = this.detail();
    return d ? roundMoney(Math.max(0, d.paidAmount)) : 0;
  });

  protected readonly isCreditWithoutCollection = computed(() => {
    const d = this.detail();
    return !!d && inferSettlementTerms(d) === SalesSettlementTerms.Credit && this.paymentDueAtPost() < 0.01;
  });

  protected readonly invoiceTotal = computed(() => this.detail()?.netTotal ?? 0);

  protected readonly remainingToDistribute = computed(() =>
    roundMoney(Math.max(0, this.paymentDueAtPost() - this.distributedTotal())),
  );

  protected readonly isBalanced = computed(() => {
    const due = this.paymentDueAtPost();
    if (due < 0.01) {
      return true;
    }
    return Math.abs(due - this.distributedTotal()) < 0.01;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesInvoiceManagement.noPermission'), 'sales-invoice-post-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasSalesInvoiceViewPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasSalesInvoiceApprovePermission(this.auth);
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostSalesInvoice(d.status) && this.hasApprovePermission() && !this.posting();
  }

  protected customerName(d: SalesInvoiceDetailDto): string {
    const ar = d.customerNameAr?.trim();
    const en = d.customerNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected formatDate = formatSalesInvoiceDate;

  protected settlementLabel(d: SalesInvoiceDetailDto): string {
    return this.i18n.translate(settlementTermsLabelKey(inferSettlementTerms(d)));
  }

  protected safeLabel(s: SafeLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? s.nameEn || s.nameAr : s.nameAr || s.nameEn;
    return `${s.code} — ${name}`;
  }

  protected bankLabel(b: BankAccountLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
    return `${b.code} — ${name}`;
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

  protected walletLabel(w: ElectronicWalletLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn || w.nameAr : w.nameAr || w.nameEn;
    return `${w.code} — ${name}`;
  }

  protected requiresReference(method: SalesInvoicePaymentMethodValue): boolean {
    return requiresMandatoryPaymentReference(method);
  }

  protected addSplit(): void {
    this.splits.push(this.createSplitGroup(SalesInvoicePaymentMethod.Cash, 0));
  }

  protected removeSplit(index: number): void {
    if (this.splits.length <= 1) return;
    this.splits.removeAt(index);
  }

  protected onMethodChange(index: number, method: SalesInvoicePaymentMethodValue): void {
    const defaultBank = resolveDefaultBankPublicId(method, this.accountingSettings());
    const defaultWallet = resolveDefaultWalletPublicId(method, this.accountingSettings());
    const group = this.splits.at(index);
    group.patchValue({
      paymentMethod: method,
      safePublicId: '',
      bankAccountPublicId: defaultBank ?? '',
      electronicWalletPublicId: defaultWallet ?? '',
      paymentReferenceNo: '',
    });
  }

  protected back(): void {
    const d = this.detail();
    if (d) {
      void this.router.navigate(['/app/sales/invoices', d.publicId]);
      return;
    }
    void this.router.navigate(['/app/sales/invoices']);
  }

  protected confirmPost(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;

    const due = this.paymentDueAtPost();

    if (due > 0.01 && !this.isBalanced()) {
      this.error.set(this.i18n.translate('salesInvoicePost.validationSplitMismatch'));
      return;
    }

    if (due > 0.01) {
      for (const ctrl of this.splits.controls) {
        const method = ctrl.controls.paymentMethod.value;
        const amount = Number(ctrl.controls.amount.value) || 0;
        if (amount <= 0) {
          this.error.set(this.i18n.translate('salesInvoicePost.validationAmountRequired'));
          return;
        }
        if (this.usesSafe(method) && !ctrl.controls.safePublicId.value.trim()) {
          this.error.set(this.i18n.translate('salesInvoicePost.validationSafeRequired'));
          return;
        }
        if ((this.usesBank(method) || this.usesCheque(method)) && !ctrl.controls.bankAccountPublicId.value.trim()) {
          this.error.set(this.i18n.translate('salesInvoicePost.validationBankRequired'));
          return;
        }
        if (this.usesWallet(method) && !ctrl.controls.electronicWalletPublicId.value.trim()) {
          this.error.set(this.i18n.translate('paymentMethod.validationWalletRequired'));
          return;
        }
        if (this.requiresReference(method) && !ctrl.controls.paymentReferenceNo.value.trim()) {
          this.error.set(this.i18n.translate('salesInvoicePost.validationReferenceRequired'));
          return;
        }
      }
    }

    const paymentSplits: PostSalesInvoicePaymentSplit[] =
      due > 0.01
        ? this.splits.controls.map((ctrl) => {
            const v = ctrl.getRawValue();
            return {
              paymentMethod: v.paymentMethod,
              amount: Number(v.amount) || 0,
              safePublicId: this.usesSafe(v.paymentMethod) ? v.safePublicId.trim() || null : null,
              bankAccountPublicId:
                this.usesBank(v.paymentMethod) || this.usesCheque(v.paymentMethod)
                  ? v.bankAccountPublicId.trim() || null
                  : null,
              electronicWalletPublicId: this.usesWallet(v.paymentMethod)
                ? v.electronicWalletPublicId.trim() || null
                : null,
              paymentReferenceNo: v.paymentReferenceNo?.trim() || null,
            };
          })
        : [];

    this.posting.set(true);
    this.api
      .post(d.publicId, {
        paymentSplits: paymentSplits.length > 0 ? paymentSplits : undefined,
        idempotencyKey: crypto.randomUUID(),
      })
      .pipe(finalize(() => this.posting.set(false)))
      .subscribe({
        next: () => {
          clearSalesInvoicePostPrefs(d.publicId);
          this.printService
            .printInvoice(d.publicId, {
              isDelivery: d.isDelivery,
              layout: d.isDelivery ? 'receipt' : null,
            })
            .pipe(catchError(() => of(undefined)))
            .subscribe(() => {
              void this.router.navigate(['/app/sales/invoices', d.publicId], {
                queryParams: { posted: '1' },
              });
            });
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private createSplitGroup(method: SalesInvoicePaymentMethodValue, amount: number) {
    return this.fb.nonNullable.group({
      paymentMethod: [method, Validators.required],
      amount: [amount, [Validators.required, Validators.min(0.01)]],
      safePublicId: [''],
      bankAccountPublicId: [''],
      electronicWalletPublicId: [''],
      paymentReferenceNo: [''],
    });
  }

  private load(): void {
    const publicId = this.route.snapshot.paramMap.get('publicId') ?? '';
    if (!publicId || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((detail) => {
        this.detail.set(detail);
        if (!detail) return;
        if (!canPostSalesInvoice(detail.status)) {
          void this.router.navigate(['/app/sales/invoices', publicId]);
          return;
        }
        this.loadTreasuryLookups(detail.branchPublicId);
        this.seedSplitsFromPrefs(detail);
      });
  }

  private loadTreasuryLookups(branchPublicId: string): void {
    const branchId = normalizeGuidString(branchPublicId) || branchPublicId;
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
      .subscribe(({ safes, banks, wallets, settings }) => {
        this.safes.set(safes);
        this.banks.set(banks);
        this.wallets.set(wallets);
        this.accountingSettings.set(settings);
      });
  }

  private seedSplitsFromPrefs(detail: SalesInvoiceDetailDto): void {
    const prefs = loadSalesInvoicePostPrefs(detail.publicId);
    const collectNow = roundMoney(Math.max(0, detail.paidAmount));

    this.splits.clear();

    if (collectNow < 0.01) {
      return;
    }

    if (prefs && prefs.paidAmount > 0) {
      this.splits.push(
        this.createSplitGroup(
          prefs.paymentMethod as SalesInvoicePaymentMethodValue,
          prefs.paidAmount,
        ),
      );
      const group = this.splits.at(0);
      const defaultBank = resolveDefaultBankPublicId(
        prefs.paymentMethod as SalesInvoicePaymentMethodValue,
        this.accountingSettings(),
      );
      const defaultWallet = resolveDefaultWalletPublicId(
        prefs.paymentMethod as SalesInvoicePaymentMethodValue,
        this.accountingSettings(),
      );
      group.patchValue({
        safePublicId: prefs.paymentSafePublicId ?? '',
        bankAccountPublicId: prefs.paymentBankAccountPublicId ?? defaultBank ?? '',
        electronicWalletPublicId: prefs.paymentElectronicWalletPublicId ?? defaultWallet ?? '',
        paymentReferenceNo: prefs.paymentReferenceNo ?? '',
      });
      return;
    }

    if (inferSettlementTerms(detail) === SalesSettlementTerms.Cash) {
      this.splits.push(this.createSplitGroup(SalesInvoicePaymentMethod.Cash, detail.netTotal));
      return;
    }

    this.splits.push(this.createSplitGroup(SalesInvoicePaymentMethod.Cash, collectNow));
  }

  private resolveError(err: unknown): string {
    return resolveSalesInvoiceError(err, this.i18n, 'salesInvoicePost.loadError');
  }
}
