import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, finalize, forkJoin, of, switchMap } from 'rxjs';
import { FiscalYearsService } from '../../../core/accounting/fiscal-years.service';
import { resolveApiError } from '../../../core/api/resolve-api-error.util';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { FormFieldComponent } from '../../../core/forms/form-field.component';
import type { DepreciationPreviewDto } from '../../../core/fixed-assets/fixed-asset.model';
import {
  authHasFixedAssetsDepreciationApprovePermission,
  authHasFixedAssetsDepreciationCreatePermission,
  authHasFixedAssetsDepreciationViewPermission,
} from '../../../core/fixed-assets/fixed-assets-permissions';
import { FixedAssetDepreciationService } from '../../../core/fixed-assets/fixed-asset-depreciation.service';
import { FixedAssetReportsService } from '../../../core/fixed-assets/fixed-asset-reports.service';
import { BranchesService } from '../../../core/branches/branches.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchListItemDto } from '../../../core/models/branch.model';
import type { AccountingPeriodListItemDto } from '../../../core/models/fiscal-year.model';
import { depreciationMethodLabelKey, localizedName } from '../fixed-assets.util';

const MONTH_OPTION_KEYS = [
  'fixedAssets.depreciationRun.months.1',
  'fixedAssets.depreciationRun.months.2',
  'fixedAssets.depreciationRun.months.3',
  'fixedAssets.depreciationRun.months.4',
  'fixedAssets.depreciationRun.months.5',
  'fixedAssets.depreciationRun.months.6',
  'fixedAssets.depreciationRun.months.7',
  'fixedAssets.depreciationRun.months.8',
  'fixedAssets.depreciationRun.months.9',
  'fixedAssets.depreciationRun.months.10',
  'fixedAssets.depreciationRun.months.11',
  'fixedAssets.depreciationRun.months.12',
] as const;

@Component({
  selector: 'app-depreciation-run',
  imports: [TranslatePipe, ReactiveFormsModule, FormFieldComponent, DecimalPipe],
  templateUrl: './depreciation-run.component.html',
  styleUrl: './depreciation-run.component.scss',
})
export class DepreciationRunComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly router = inject(Router);
  private readonly branchesApi = inject(BranchesService);
  private readonly fiscalApi = inject(FiscalYearsService);
  private readonly depreciationApi = inject(FixedAssetDepreciationService);
  private readonly reportsApi = inject(FixedAssetReportsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly monthOptions = MONTH_OPTION_KEYS.map((labelKey, index) => ({
    value: index + 1,
    labelKey,
  }));

  protected readonly previewLoading = signal(false);
  protected readonly actionBusy = signal(false);
  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly periods = signal<AccountingPeriodListItemDto[]>([]);
  protected readonly preview = signal<DepreciationPreviewDto | null>(null);
  protected readonly batchPublicId = signal<string | null>(null);
  protected readonly totalActiveAssets = signal(0);
  protected readonly pendingAssetCount = signal(0);
  protected readonly periodBatchStatus = signal('None');
  protected readonly selectedMonth = signal(new Date().getMonth() + 1);
  protected readonly selectedYear = signal(new Date().getFullYear());

  protected readonly yearOptions = computed(() => {
    const years = new Set<number>();
    for (const p of this.periods()) {
      years.add(new Date(p.startDate).getFullYear());
    }
    if (!years.size) years.add(this.selectedYear());
    return [...years].sort((a, b) => b - a);
  });

  protected readonly periodIsPosted = computed(() => this.periodBatchStatus() === 'Posted');

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    accountingPeriodPublicId: ['', Validators.required],
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'depreciation-run-perm-0');
      }
    });

    forkJoin({
      branches: this.branchesApi.listPaged({ pageNumber: 1, pageSize: 200 }).pipe(catchError(() => of({ items: [] }))),
      fiscal: this.fiscalApi.getCurrent().pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, fiscal }) => {
        this.branches.set(branches.items ?? []);
        const defaultBranch = this.tokenStore.getBranchPublicId();
        if (defaultBranch) {
          this.form.patchValue({ branchPublicId: defaultBranch });
          this.loadBranchContext(defaultBranch);
        }
        if (fiscal?.publicId) {
          this.fiscalApi
            .listPeriods(fiscal.publicId)
            .pipe(catchError(() => of([] as AccountingPeriodListItemDto[])), takeUntilDestroyed(this.destroyRef))
            .subscribe((periods) => {
              const openPeriods = periods.filter((p) => !p.isClosed);
              this.periods.set(openPeriods);
              const open = openPeriods.find((p) => !p.isClosed) ?? openPeriods[0];
              if (open) {
                const start = new Date(open.startDate);
                this.selectedMonth.set(start.getMonth() + 1);
                this.selectedYear.set(start.getFullYear());
                this.form.patchValue({ accountingPeriodPublicId: open.publicId });
              }
            });
        }
      });

    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => {
        if (branchId) this.loadBranchContext(branchId);
      });
  }

  protected hasViewPermission(): boolean {
    return authHasFixedAssetsDepreciationViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasFixedAssetsDepreciationCreatePermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasFixedAssetsDepreciationApprovePermission(this.auth);
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected formatMoney(v: number): string {
    return this.currencyFormat.format(v);
  }

  protected assetName(nameAr: string, nameEn: string): string {
    return localizedName(this.i18n, nameAr, nameEn);
  }

  protected methodLabel = depreciationMethodLabelKey;

  protected periodStatusLabel(): string {
    const status = this.periodBatchStatus();
    if (status === 'Posted') return 'fixedAssets.depreciationRun.statusPosted';
    if (status === 'Approved') return 'fixedAssets.depreciationRun.statusApproved';
    if (status === 'Draft') return 'fixedAssets.depreciationRun.statusDraft';
    return 'fixedAssets.depreciationRun.statusPending';
  }

  protected periodStatusHint(): string {
    const status = this.periodBatchStatus();
    if (status === 'Posted') return 'fixedAssets.depreciationRun.statusPostedHint';
    if (status === 'Approved') return 'fixedAssets.depreciationRun.statusApprovedHint';
    if (status === 'Draft') return 'fixedAssets.depreciationRun.statusDraftHint';
    return 'fixedAssets.depreciationRun.statusPendingHint';
  }

  protected previewResultsTitle(p: DepreciationPreviewDto): string {
    const month = this.selectedMonth();
    const year = this.selectedYear();
    const monthLabel = this.i18n.translate(`fixedAssets.depreciationRun.months.${month}`);
    return this.i18n.translate('fixedAssets.depreciationRun.previewResultsTitle', {
      month: monthLabel,
      year: String(year),
    });
  }

  protected onMonthChange(raw: string): void {
    this.selectedMonth.set(Number(raw));
    this.syncPeriodFromMonthYear();
  }

  protected onYearChange(raw: string): void {
    this.selectedYear.set(Number(raw));
    this.syncPeriodFromMonthYear();
  }

  protected onBranchChange(): void {
    this.preview.set(null);
    this.batchPublicId.set(null);
  }

  protected loadPreview(): void {
    if (!this.hasViewPermission() || this.form.invalid) return;
    const { branchPublicId, accountingPeriodPublicId } = this.form.getRawValue();
    this.previewLoading.set(true);
    this.depreciationApi
      .preview(branchPublicId, accountingPeriodPublicId)
      .pipe(finalize(() => this.previewLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.preview.set(p);
          this.batchPublicId.set(p.batchPublicId ?? null);
          this.totalActiveAssets.set(p.totalActiveAssets);
          this.pendingAssetCount.set(p.pendingAssetCount);
          this.periodBatchStatus.set(p.periodBatchStatus || 'None');
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected canPostToLedger(p: DepreciationPreviewDto): boolean {
    if (p.periodBatchStatus === 'Posted') return false;
    if (p.periodBatchStatus === 'Approved') return true;
    return p.assetCount > 0;
  }

  protected postToLedger(): void {
    if (!this.hasApprovePermission()) return;
    const { branchPublicId, accountingPeriodPublicId } = this.form.getRawValue();
    if (this.form.invalid) return;

    this.actionBusy.set(true);
    const status = this.periodBatchStatus();
    const existingBatch = this.batchPublicId();

    if (status === 'Approved' && existingBatch) {
      this.depreciationApi
        .postBatch(existingBatch, `depreciation-post:${existingBatch}`)
        .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
        next: () => {
          this.periodBatchStatus.set('Posted');
          this.success.set(this.i18n.translate('fixedAssets.depreciationRun.postSuccess'));
          this.loadPreview();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
      return;
    }

    const run$ =
      existingBatch && status === 'Draft'
        ? of(existingBatch)
        : this.depreciationApi.runBatch(branchPublicId, accountingPeriodPublicId);

    run$
      .pipe(
        switchMap((batchId) => {
          this.batchPublicId.set(batchId);
          const idempotencyKey = `depreciation-post:${batchId}`;
          return this.depreciationApi.approveBatch(batchId).pipe(
            switchMap(() => this.depreciationApi.postBatch(batchId, idempotencyKey)),
          );
        }),
        finalize(() => this.actionBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.periodBatchStatus.set('Posted');
          this.success.set(this.i18n.translate('fixedAssets.depreciationRun.postSuccess'));
          this.loadPreview();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected cancelOperation(): void {
    this.preview.set(null);
    this.batchPublicId.set(null);
    this.pendingAssetCount.set(0);
    this.periodBatchStatus.set('None');
  }

  protected openHistory(): void {
    void this.router.navigate(['/app/journal-entries']);
  }

  protected printPreview(): void {
    window.print();
  }

  protected exportPreviewCsv(p: DepreciationPreviewDto): void {
    const header = [
      this.i18n.translate('fixedAssets.common.code'),
      this.i18n.translate('fixedAssets.common.name'),
      this.i18n.translate('fixedAssets.common.bookValue'),
      this.i18n.translate('fixedAssets.depreciationRun.colRate'),
      this.i18n.translate('fixedAssets.depreciationRun.colPeriodAmount'),
      this.i18n.translate('fixedAssets.depreciationRun.colNetValue'),
      this.i18n.translate('fixedAssets.common.status'),
    ];
    const rows = p.lines.map((line) => [
      line.code,
      this.assetName(line.nameAr, line.nameEn),
      String(line.bookValue),
      `${line.depreciationRatePercent}%`,
      String(line.amount),
      String(line.netBookValue),
      line.isProcessed
        ? this.i18n.translate('fixedAssets.depreciationRun.lineProcessed')
        : this.i18n.translate('fixedAssets.depreciationRun.linePending'),
    ]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `depreciation-preview-${this.selectedYear()}-${this.selectedMonth()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private loadBranchContext(branchPublicId: string): void {
    this.reportsApi
      .getDashboard(branchPublicId)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((dashboard) => {
        if (dashboard) this.totalActiveAssets.set(dashboard.activeAssets);
      });
  }

  private syncPeriodFromMonthYear(): void {
    const month = this.selectedMonth();
    const year = this.selectedYear();
    const match = this.periods().find((p) => {
      const start = new Date(p.startDate);
      return start.getMonth() + 1 === month && start.getFullYear() === year;
    });
    if (match) {
      this.form.patchValue({ accountingPeriodPublicId: match.publicId });
      this.preview.set(null);
      this.batchPublicId.set(null);
    } else {
      this.form.patchValue({ accountingPeriodPublicId: '' });
    }
  }

  private resolveError(err: unknown): string {
    return resolveApiError(err, this.i18n, {
      forbiddenKey: 'fixedAssets.common.noPermission',
      fallbackKey: 'fixedAssets.common.actionError',
    });
  }
}
