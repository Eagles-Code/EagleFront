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
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, finalize, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { SafeLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { BankAccountLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import {
  SalesReturnRefundMethod,
  type SalesReturnDetailDto,
  type SalesReturnPostPreviewDto,
  type SalesReturnRefundMethodValue,
} from '../../../../core/sales/sales-return.model';
import {
  authHasSalesReturnApprovePermission,
  authHasSalesReturnViewPermission,
} from '../../../../core/sales/sales-return-permissions';
import { resolveSalesReturnError } from '../../../../core/sales/sales-return-error.util';
import { SalesReturnsService } from '../../../../core/sales/sales-returns.service';
import {
  usesBankPayment,
  usesChequePayment,
  usesSafePayment,
  usesWalletPayment,
  requiresPaymentReference,
  requiresMandatoryPaymentReference,
} from '../../../../core/treasury/payment-method.util';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import { BankAccountsLookupService } from '../../../../core/treasury/bank-accounts-lookup.service';
import { ElectronicWalletsLookupService } from '../../../../core/treasury/electronic-wallets-lookup.service';
import type { ElectronicWalletLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { canPostSalesReturn, formatSalesReturnDate, reasonLabel, roundMoney } from '../sales-return.util';

type RefundChannel = 'safe' | 'bank';

@Component({
  selector: 'app-sales-return-post',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe,
    CurrencyAmountPipe,
  
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './sales-return-post.component.html',
  styleUrls: ['./sales-return-post.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesReturnPostComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly SalesReturnRefundMethod = SalesReturnRefundMethod;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(SalesReturnsService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly banksApi = inject(BankAccountsLookupService);
  private readonly walletsApi = inject(ElectronicWalletsLookupService);

  protected readonly loading = signal(true);
  protected readonly posting = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly detail = signal<SalesReturnDetailDto | null>(null);
  protected readonly preview = signal<SalesReturnPostPreviewDto | null>(null);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly banks = signal<BankAccountLedgerLookupDto[]>([]);
  protected readonly wallets = signal<ElectronicWalletLedgerLookupDto[]>([]);
  protected readonly refundChannel = signal<RefundChannel>('safe');

  protected readonly splits = this.fb.array([
    this.createSplitGroup(SalesReturnRefundMethod.Cash, 0),
  ]);

  protected readonly distributedTotal = computed(() =>
    roundMoney(
      this.splits.controls.reduce((sum, ctrl) => sum + (Number(ctrl.controls.amount.value) || 0), 0),
    ),
  );

  protected readonly refundTotal = computed(() => this.detail()?.refundAmount ?? 0);

  protected readonly remainingToDistribute = computed(() =>
    roundMoney(Math.max(0, this.refundTotal() - this.distributedTotal())),
  );

  protected readonly isBalanced = computed(
    () => Math.abs(this.refundTotal() - this.distributedTotal()) < 0.01,
  );

  protected readonly journalLines = computed(() => {
    const p = this.preview();
    if (!p) return [];
    return [...(p.journalLines ?? []), ...(p.inventoryLines ?? [])];
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesReturnManagement.noPermission'), 'sales-return-post-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasSalesReturnViewPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasSalesReturnApprovePermission(this.auth);
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostSalesReturn(d.status) && this.hasApprovePermission() && !this.posting();
  }

  protected customerName(d: SalesReturnDetailDto): string {
    const ar = d.customerNameAr?.trim();
    const en = d.customerNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected formatDate = formatSalesReturnDate;

  protected returnReason(d: SalesReturnDetailDto): string {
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

  protected walletLabel(w: ElectronicWalletLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn || w.nameAr : w.nameAr || w.nameEn;
    return `${w.code} — ${name}`;
  }

  protected setRefundChannel(channel: RefundChannel): void {
    this.refundChannel.set(channel);
    const defaultMethod =
      channel === 'bank' ? SalesReturnRefundMethod.BankTransfer : SalesReturnRefundMethod.Cash;
    this.splits.clear();
    this.splits.push(this.createSplitGroup(defaultMethod, this.refundTotal()));
    this.refreshPreview();
  }

  protected usesSafe(method: SalesReturnRefundMethodValue | number): boolean {
    return usesSafePayment(Number(method) as SalesReturnRefundMethodValue);
  }

  protected usesBank(method: SalesReturnRefundMethodValue | number): boolean {
    const m = Number(method);
    return m === SalesReturnRefundMethod.BankTransfer || usesBankPayment(m);
  }

  protected usesCheque(method: SalesReturnRefundMethodValue | number): boolean {
    return usesChequePayment(Number(method) as SalesReturnRefundMethodValue);
  }

  protected usesWallet(method: SalesReturnRefundMethodValue | number): boolean {
    return usesWalletPayment(Number(method) as SalesReturnRefundMethodValue);
  }

  protected requiresReference(method: SalesReturnRefundMethodValue | number): boolean {
    return requiresPaymentReference(Number(method) as SalesReturnRefundMethodValue);
  }

  protected addSplit(): void {
    const method =
      this.refundChannel() === 'bank'
        ? SalesReturnRefundMethod.BankTransfer
        : SalesReturnRefundMethod.Cash;
    this.splits.push(this.createSplitGroup(method, 0));
  }

  protected removeSplit(index: number): void {
    if (this.splits.length <= 1) return;
    this.splits.removeAt(index);
  }

  protected onMethodChange(index: number, method: SalesReturnRefundMethodValue | string): void {
    const parsed = Number(method) as SalesReturnRefundMethodValue;
    const group = this.splits.at(index);
    group.patchValue({
      paymentMethod: parsed,
      safePublicId: '',
      bankAccountPublicId: '',
      electronicWalletPublicId: '',
    });
    this.refreshPreview();
  }

  protected back(): void {
    const d = this.detail();
    if (d) {
      void this.router.navigate(['/app/sales/returns', d.publicId]);
      return;
    }
    void this.router.navigate(['/app/sales/returns']);
  }

  protected confirmPost(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;

    if (!this.isBalanced()) {
      this.error.set(this.i18n.translate('salesReturnPost.validationSplitMismatch'));
      return;
    }

    for (const ctrl of this.splits.controls) {
      const method = Number(ctrl.controls.paymentMethod.value) as SalesReturnRefundMethodValue;
      const amount = Number(ctrl.controls.amount.value) || 0;
      if (amount <= 0) {
        this.error.set(this.i18n.translate('salesReturnPost.validationAmountRequired'));
        return;
      }
      if (this.usesSafe(method) && !ctrl.controls.safePublicId.value.trim()) {
        this.error.set(this.i18n.translate('salesReturnPost.validationSafeRequired'));
        return;
      }
      if ((this.usesBank(method) || this.usesCheque(method)) && !ctrl.controls.bankAccountPublicId.value.trim()) {
        this.error.set(this.i18n.translate('salesReturnPost.validationBankRequired'));
        return;
      }
      if (this.usesWallet(method) && !ctrl.controls.electronicWalletPublicId.value.trim()) {
        this.error.set(this.i18n.translate('paymentMethod.validationWalletRequired'));
        return;
      }
      if (
        requiresMandatoryPaymentReference(method) &&
        !ctrl.controls.paymentReferenceNo.value.trim()
      ) {
        this.error.set(this.i18n.translate('salesReturnPost.validationReferenceRequired'));
        return;
      }
    }

    const refundSplits = this.splits.controls.map((ctrl) => {
      const v = ctrl.getRawValue();
      const method = Number(v.paymentMethod) as SalesReturnRefundMethodValue;
      return {
        paymentMethod: method,
        amount: Number(v.amount) || 0,
        safePublicId: this.usesSafe(method) ? v.safePublicId.trim() || null : null,
        bankAccountPublicId:
          this.usesBank(method) || this.usesCheque(method)
            ? v.bankAccountPublicId.trim() || null
            : null,
        electronicWalletPublicId: this.usesWallet(method) ? v.electronicWalletPublicId.trim() || null : null,
        paymentReferenceNo: v.paymentReferenceNo.trim() || null,
      };
    });

    const primarySafe = refundSplits.find((s) => s.safePublicId)?.safePublicId ?? null;

    this.posting.set(true);
    this.api
      .post(d.publicId, {
        refundSplits,
        refundSafePublicId: primarySafe,
        idempotencyKey: crypto.randomUUID(),
      })
      .pipe(finalize(() => this.posting.set(false)))
      .subscribe({
        next: () => void this.router.navigate(['/app/sales/returns', d.publicId]),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private createSplitGroup(method: SalesReturnRefundMethodValue, amount: number) {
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
        if (!canPostSalesReturn(detail.status)) {
          void this.router.navigate(['/app/sales/returns', publicId]);
          return;
        }
        this.loadTreasuryLookups(detail.branchPublicId);
        this.seedSplits(detail.refundAmount);
        this.refreshPreview();
      });
  }

  private loadTreasuryLookups(branchPublicId: string): void {
    const branchId = normalizeGuidString(branchPublicId) || branchPublicId;
    forkJoin({
      safes: this.safesApi.lookup(branchId).pipe(catchError(() => of([] as SafeLedgerLookupDto[]))),
      banks: this.banksApi.lookup().pipe(catchError(() => of([] as BankAccountLedgerLookupDto[]))),
      wallets: this.walletsApi.lookup().pipe(catchError(() => of([] as ElectronicWalletLedgerLookupDto[]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ safes, banks, wallets }) => {
        this.safes.set(safes);
        this.banks.set(banks);
        this.wallets.set(wallets);
      });
  }

  private seedSplits(amount: number): void {
    this.splits.clear();
    this.splits.push(this.createSplitGroup(SalesReturnRefundMethod.Cash, amount));
  }

  protected refreshPreview(): void {
    const d = this.detail();
    if (!d) return;
    const safeId = this.splits.at(0)?.controls.safePublicId.value.trim() || null;
    this.previewLoading.set(true);
    this.api
      .getPostPreview(d.publicId, safeId)
      .pipe(
        debounceTime(150),
        catchError(() => of(null)),
        finalize(() => this.previewLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((preview) => this.preview.set(preview));
  }

  private resolveError(err: unknown): string {
    return resolveSalesReturnError(err, this.i18n, 'salesReturnPost.loadError');
  }
}
