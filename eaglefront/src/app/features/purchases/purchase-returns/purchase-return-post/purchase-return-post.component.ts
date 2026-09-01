import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { CurrencyAmountOnlyPipe } from '../../../../core/currency';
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
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, finalize, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingSettingsService } from '../../../../core/accounting/accounting-settings.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { SafeLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { BankAccountLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { AccountingSettingDetailDto } from '../../../../core/models/accounting-setting.model';
import { OrganizationService } from '../../../../core/organizations/organization.service';
import {
  PurchaseInvoicePaymentMethod,
  PurchaseSettlementTerms,
  type PurchaseInvoicePaymentMethodValue,
} from '../../../../core/purchases/purchase-invoice.model';
import {
  type PurchaseReturnDetailDto,
  type PurchaseReturnPostPreviewDto,
} from '../../../../core/purchases/purchase-return.model';
import {
  authHasPurchaseReturnApprovePermission,
  authHasPurchaseReturnViewPermission,
} from '../../../../core/purchases/purchase-return-permissions';
import { resolvePurchaseReturnError } from '../../../../core/purchases/purchase-return-error.util';
import { PurchaseReturnsService } from '../../../../core/purchases/purchase-returns.service';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import { BankAccountsLookupService } from '../../../../core/treasury/bank-accounts-lookup.service';
import {
  usesBankPayment,
  usesChequePayment,
  usesSafePayment,
  requiresMandatoryPaymentReference,
  resolveDefaultBankPublicId,
} from '../../../../core/treasury/payment-method.util';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { canPostPurchaseReturn, formatPurchaseReturnDate, reasonLabel } from '../purchase-return.util';

@Component({
  selector: 'app-purchase-return-post',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe,
    CurrencyAmountPipe,
  
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './purchase-return-post.component.html',
  styleUrl: './purchase-return-post.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseReturnPostComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly PurchaseSettlementTerms = PurchaseSettlementTerms;
  protected readonly PurchaseInvoicePaymentMethod = PurchaseInvoicePaymentMethod;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseReturnsService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly settingsApi = inject(AccountingSettingsService);
  private readonly orgApi = inject(OrganizationService);

  protected readonly loading = signal(true);
  protected readonly posting = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly detail = signal<PurchaseReturnDetailDto | null>(null);
  protected readonly preview = signal<PurchaseReturnPostPreviewDto | null>(null);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly accountingSettings = signal<AccountingSettingDetailDto | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    refundPaymentMethod: [PurchaseInvoicePaymentMethod.Cash as PurchaseInvoicePaymentMethodValue],
    refundSafePublicId: [''],
    refundBankAccountPublicId: [''],
    refundPaymentInstrumentNo: [''],
  });

  protected readonly isCashRefund = computed(() => {
    const d = this.detail();
    return !!d && d.settlementTerms === PurchaseSettlementTerms.Cash && d.refundAmount > 0;
  });

  protected readonly journalLines = computed(() => {
    const p = this.preview();
    if (!p) return [];
    return [...(p.journalLines ?? []), ...(p.inventoryLines ?? [])];
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseReturnManagement.noPermission'), 'purchase-return-post-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());

    this.form.valueChanges
      .pipe(debounceTime(150), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshPreview());
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseReturnViewPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasPurchaseReturnApprovePermission(this.auth);
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostPurchaseReturn(d.status) && this.hasApprovePermission() && !this.posting();
  }

  protected supplierName(d: PurchaseReturnDetailDto): string {
    const ar = d.supplierNameAr?.trim();
    const en = d.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected settlementTermsLabel(d: PurchaseReturnDetailDto): string {
    return d.settlementTerms === PurchaseSettlementTerms.Cash
      ? this.i18n.translate('purchaseReturnPost.settlementCash')
      : this.i18n.translate('purchaseReturnPost.settlementCredit');
  }

  protected formatDate = formatPurchaseReturnDate;

  protected returnReason(d: PurchaseReturnDetailDto): string {
    return reasonLabel(d, this.i18n.lang());
  }

  protected accountName(line: { accountNameAr: string; accountNameEn: string }): string {
    return this.i18n.lang() === 'en' ? line.accountNameEn || line.accountNameAr : line.accountNameAr || line.accountNameEn;
  }

  protected safeLabel(s: SafeLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? s.nameEn || s.nameAr : s.nameAr || s.nameEn;
    return `${s.code} — ${name}`;
  }

  protected bankLabel(b: BankAccountLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
    return `${b.code} — ${name}`;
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

  protected onRefundMethodChange(method: PurchaseInvoicePaymentMethodValue): void {
    const defaultBank = resolveDefaultBankPublicId(method, this.accountingSettings());
    this.form.patchValue({
      refundPaymentMethod: method,
      refundSafePublicId: '',
      refundBankAccountPublicId: defaultBank ?? '',
      refundPaymentInstrumentNo: '',
    });
    this.refreshPreview();
  }

  protected back(): void {
    const d = this.detail();
    if (d) {
      void this.router.navigate(['/app/purchases/returns', d.publicId]);
      return;
    }
    void this.router.navigate(['/app/purchases/returns']);
  }

  protected confirmPost(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;

    if (this.isCashRefund()) {
      const method = this.form.controls.refundPaymentMethod.value;
      if (this.usesSafe(method) && !this.form.controls.refundSafePublicId.value.trim()) {
        this.error.set(this.i18n.translate('purchaseReturnPost.validationSafeRequired'));
        return;
      }
      if (
        (this.usesBank(method) || this.usesCheque(method)) &&
        !this.form.controls.refundBankAccountPublicId.value.trim()
      ) {
        this.error.set(this.i18n.translate('purchaseReturnPost.validationBankRequired'));
        return;
      }
      if (
        requiresMandatoryPaymentReference(method) &&
        !this.form.controls.refundPaymentInstrumentNo.value.trim()
      ) {
        this.error.set(this.i18n.translate('purchaseReturnPost.validationReferenceRequired'));
        return;
      }
    }

    const raw = this.form.getRawValue();
    const method = raw.refundPaymentMethod;

    this.posting.set(true);
    this.api
      .post(d.publicId, {
        refundSafePublicId: this.usesSafe(method) ? raw.refundSafePublicId.trim() || null : null,
        refundPaymentMethod: this.isCashRefund() ? method : null,
        refundBankAccountPublicId:
          this.usesBank(method) || this.usesCheque(method)
            ? raw.refundBankAccountPublicId.trim() || null
            : null,
        refundPaymentInstrumentNo: raw.refundPaymentInstrumentNo.trim() || null,
        idempotencyKey: crypto.randomUUID(),
      })
      .pipe(finalize(() => this.posting.set(false)))
      .subscribe({
        next: () => void this.router.navigate(['/app/purchases/returns', d.publicId]),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected refreshPreview(): void {
    const d = this.detail();
    if (!d) return;

    const raw = this.form.getRawValue();
    const method = raw.refundPaymentMethod;
    const previewOpts = this.isCashRefund()
      ? {
          refundSafePublicId: this.usesSafe(method) ? raw.refundSafePublicId.trim() || null : null,
          refundPaymentMethod: method,
          refundBankAccountPublicId:
            this.usesBank(method) || this.usesCheque(method)
              ? raw.refundBankAccountPublicId.trim() || null
              : null,
          refundPaymentInstrumentNo: raw.refundPaymentInstrumentNo.trim() || null,
        }
      : undefined;

    this.previewLoading.set(true);
    this.api
      .getPostPreview(d.publicId, previewOpts)
      .pipe(
        catchError(() => of(null)),
        finalize(() => this.previewLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((preview) => this.preview.set(preview));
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
        if (!canPostPurchaseReturn(detail.status)) {
          void this.router.navigate(['/app/purchases/returns', publicId]);
          return;
        }
        this.loadTreasuryLookups(detail.branchPublicId);
        this.refreshPreview();
      });
  }

  private loadTreasuryLookups(branchPublicId: string): void {
    const branchId = normalizeGuidString(branchPublicId) || branchPublicId;
    forkJoin({
      safes: this.safesApi.lookup(branchId).pipe(catchError(() => of([] as SafeLedgerLookupDto[]))),
      banks: this.banksApi.lookup().pipe(catchError(() => of([] as BankAccountLedgerLookupDto[]))),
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
      .subscribe(({ safes, banks, settings }) => {
        this.safes.set(safes);
        this.banks.set(banks);
        this.accountingSettings.set(settings);
      });
  }

  private resolveError(err: unknown): string {
    return resolvePurchaseReturnError(err, this.i18n, 'purchaseReturnPost.loadError');
  }
}
