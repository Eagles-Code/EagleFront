import { I18nService } from '../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import { AssetCategoriesService } from '../../../core/fixed-assets/asset-categories.service';
import type { AssetCategoryLookupDto } from '../../../core/fixed-assets/asset-category.model';
import type { AssetRegisterReportRowDto } from '../../../core/fixed-assets/fixed-asset.model';
import { FixedAssetStatus } from '../../../core/fixed-assets/fixed-asset.model';
import { authHasFixedAssetsReportViewPermission } from '../../../core/fixed-assets/fixed-assets-permissions';
import { FixedAssetReportsService } from '../../../core/fixed-assets/fixed-asset-reports.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { mapListRowsToDocument } from '../../../core/print-export/mappers/list-rows.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import { FormsModule } from '@angular/forms';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import {
  FIXED_ASSET_STATUS_FILTERS,
  fixedAssetStatusFilterKey,
  fixedAssetStatusLabelKey,
  fixedAssetStatusMatches,
  formatFixedAssetDate,
  localizedName,
  type FixedAssetStatusFilter,
} from '../fixed-assets.util';

interface ReportCategoryGroup {
  key: string;
  label: string;
  rows: AssetRegisterReportRowDto[];
  totals: {
    acquisitionCost: number;
    accumulatedDepreciation: number;
    bookValue: number;
  };
}

interface AppliedReportFilters {
  branchId: string;
  categoryId: string;
  costCenterId: string;
  dateFrom: string;
  dateTo: string;
  statuses: FixedAssetStatusFilter[];
}

const REPORT_STATUS_OPTIONS: readonly FixedAssetStatusFilter[] = FIXED_ASSET_STATUS_FILTERS.filter(
  (status) => status !== 'all',
);

@Component({
  selector: 'app-asset-register-report',
  imports: [TranslatePipe, FormsModule, AppDateInputComponent],
  templateUrl: './asset-register-report.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './asset-register-report.component.scss'],
})
export class AssetRegisterReportComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly reportsApi = inject(FixedAssetReportsService);
  private readonly branchLookupApi = inject(BranchLookupService);
  private readonly categoriesApi = inject(AssetCategoriesService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'fixed-assets.report';
  protected override get reportFileName(): string {
    return 'asset-register-report';
  }

  protected readonly loading = signal(false);
  protected readonly rows = signal<AssetRegisterReportRowDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly categories = signal<AssetCategoryLookupDto[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly reportGeneratedAt = signal<Date | null>(null);
  protected readonly appliedFilters = signal<AppliedReportFilters | null>(null);
  protected readonly collapsedGroups = signal<Set<string>>(new Set());

  protected readonly draftBranchId = signal('');
  protected readonly draftCategoryId = signal('');
  protected readonly draftCostCenterId = signal('');
  protected readonly draftDateFrom = signal('');
  protected readonly draftDateTo = signal('');
  protected readonly draftStatuses = signal<FixedAssetStatusFilter[]>([
    FixedAssetStatus.Active,
    FixedAssetStatus.UnderMaintenance,
  ]);

  protected readonly reportStatusOptions = REPORT_STATUS_OPTIONS;
  protected readonly statusFilterKey = fixedAssetStatusFilterKey;

  protected readonly hasReport = computed(() => this.reportGeneratedAt() !== null);

  protected readonly filteredRows = computed(() => {
    const applied = this.appliedFilters();
    const list = this.rows();
    if (!applied) return list;
    return list.filter((row) => this.matchesAppliedFilters(row, applied));
  });

  protected readonly categoryGroups = computed((): ReportCategoryGroup[] => {
    const groups = new Map<string, ReportCategoryGroup>();
    for (const row of this.filteredRows()) {
      const label = this.i18n.lang() === 'en' ? row.categoryNameEn : row.categoryNameAr;
      const key = label.trim() || '—';
      const existing = groups.get(key);
      if (existing) {
        existing.rows.push(row);
        existing.totals.acquisitionCost += row.acquisitionCost;
        existing.totals.accumulatedDepreciation += row.accumulatedDepreciation;
        existing.totals.bookValue += row.bookValue;
      } else {
        groups.set(key, {
          key,
          label: key,
          rows: [row],
          totals: {
            acquisitionCost: row.acquisitionCost,
            accumulatedDepreciation: row.accumulatedDepreciation,
            bookValue: row.bookValue,
          },
        });
      }
    }
    return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, this.i18n.lang()));
  });

  protected readonly grandTotals = computed(() => {
    const rows = this.filteredRows();
    return rows.reduce(
      (acc, row) => ({
        count: acc.count + 1,
        acquisitionCost: acc.acquisitionCost + row.acquisitionCost,
        accumulatedDepreciation: acc.accumulatedDepreciation + row.accumulatedDepreciation,
        bookValue: acc.bookValue + row.bookValue,
      }),
      { count: 0, acquisitionCost: 0, accumulatedDepreciation: 0, bookValue: 0 },
    );
  });

  protected readonly globalRowIndex = computed(() => {
    const map = new Map<string, number>();
    let index = 0;
    for (const group of this.categoryGroups()) {
      if (this.isGroupCollapsed(group.key)) continue;
      for (const row of group.rows) {
        index += 1;
        map.set(row.publicId, index);
      }
    }
    return map;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'asset-register-report-perm-0');
      }
    });

    super();
    afterNextRender(() => {
      this.ensureDefaultTemplate();
      forkJoin({
        branches: this.branchLookupApi.getLookup().pipe(catchError(() => of([] as BranchLookupItem[]))),
        categories: this.categoriesApi.lookup(false).pipe(catchError(() => of([] as AssetCategoryLookupDto[]))),
        costCenters: this.costCentersApi.lookup(false).pipe(catchError(() => of([] as CostCenterLookupDto[]))),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(({ branches, categories, costCenters }) => {
          this.branches.set(branches);
          this.categories.set(categories);
          this.costCenters.set(costCenters);
          const defaultBranch = this.tokenStore.getBranchPublicId();
          if (defaultBranch) this.draftBranchId.set(defaultBranch);
        });
    });
  }

  protected hasViewPermission(): boolean {
    return authHasFixedAssetsReportViewPermission(this.auth);
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected categoryLabel(c: AssetCategoryLookupDto): string {
    return this.i18n.lang() === 'en' ? c.nameEn || c.nameAr : c.nameAr || c.nameEn;
  }

  protected costCenterLabel(cc: CostCenterLookupDto): string {
    const name = this.i18n.lang() === 'en' ? cc.nameEn || cc.nameAr : cc.nameAr || cc.nameEn;
    return `${cc.code} — ${name}`;
  }

  protected formatDate = (d: string) => formatFixedAssetDate(this.i18n, d);
  protected formatMoney = (v: number) => this.currencyFormat.format(v);
  protected displayName = (row: AssetRegisterReportRowDto) => localizedName(this.i18n, row.nameAr, row.nameEn);

  protected trackReportRow(index: number, row: AssetRegisterReportRowDto): string {
    return row.publicId || `${row.code}-${index}`;
  }

  protected isStatusDraftChecked(status: FixedAssetStatusFilter): boolean {
    return this.draftStatuses().includes(status);
  }

  protected toggleDraftStatus(status: FixedAssetStatusFilter): void {
    this.draftStatuses.update((current) => {
      if (current.includes(status)) {
        const next = current.filter((s) => s !== status);
        return next.length ? next : current;
      }
      return [...current, status];
    });
  }

  protected resetFilters(): void {
    this.draftBranchId.set(this.tokenStore.getBranchPublicId() ?? '');
    this.draftCategoryId.set('');
    this.draftCostCenterId.set('');
    this.draftDateFrom.set('');
    this.draftDateTo.set('');
    this.draftStatuses.set([FixedAssetStatus.Active, FixedAssetStatus.UnderMaintenance]);
    this.rows.set([]);
    this.appliedFilters.set(null);
    this.reportGeneratedAt.set(null);
    this.collapsedGroups.set(new Set());
  }

  protected runReport(): void {
    const branchId = this.draftBranchId().trim();
    if (!branchId || !this.hasViewPermission()) return;
    this.loading.set(true);
    this.reportsApi
      .getAssetRegister(
        branchId,
        this.draftCategoryId() || null,
        this.draftCostCenterId() || null,
      )
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.rows.set(rows);
          this.appliedFilters.set({
            branchId,
            categoryId: this.draftCategoryId(),
            costCenterId: this.draftCostCenterId(),
            dateFrom: this.draftDateFrom(),
            dateTo: this.draftDateTo(),
            statuses: [...this.draftStatuses()],
          });
          this.reportGeneratedAt.set(new Date());
          this.collapsedGroups.set(new Set());
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected appliedBranchLabel(): string {
    const applied = this.appliedFilters();
    if (!applied) return '—';
    const branch = this.branches().find((b) => b.publicId === applied.branchId);
    return branch ? this.branchLabel(branch) : '—';
  }

  protected appliedCategoryLabel(): string {
    const applied = this.appliedFilters();
    if (!applied?.categoryId) return this.i18n.translate('fixedAssets.common.allCategories');
    const category = this.categories().find((c) => c.publicId === applied.categoryId);
    return category ? this.categoryLabel(category) : '—';
  }

  protected appliedStatusLabel(): string {
    const applied = this.appliedFilters();
    if (!applied?.statuses.length) return this.i18n.translate('fixedAssets.assetRegisterReport.statusAll');
    return applied.statuses
      .map((status) => this.i18n.translate(fixedAssetStatusLabelKey(status)))
      .join(this.i18n.lang() === 'ar' ? '، ' : ', ');
  }

  protected periodLabel(): string {
    const applied = this.appliedFilters();
    if (!applied?.dateFrom && !applied?.dateTo) {
      return this.i18n.translate('fixedAssets.assetRegisterReport.periodAll');
    }
    const from = applied?.dateFrom ? this.formatDate(applied.dateFrom) : '…';
    const to = applied?.dateTo ? this.formatDate(applied.dateTo) : '…';
    return this.i18n.translate('fixedAssets.assetRegisterReport.periodRange', { from, to });
  }

  protected extractedAtLabel(): string {
    const at = this.reportGeneratedAt();
    if (!at) return '—';
    return new Intl.DateTimeFormat(this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-GB', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(at);
  }

  protected systemUserLabel(): string {
    const user = this.auth.user();
    if (!user) return '—';
    return this.i18n.lang() === 'en'
      ? user.fullNameEn || user.fullNameAr || user.userName
      : user.fullNameAr || user.fullNameEn || user.userName;
  }

  protected deviceIdLabel(): string {
    const branch = this.appliedFilters()?.branchId ?? this.tokenStore.getBranchPublicId() ?? 'SYS';
    return `ERP-${branch.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  }

  protected groupCountLabel(count: number): string {
    if (count === 1) return this.i18n.translate('fixedAssets.assetRegisterReport.groupAssetCountOne');
    return this.i18n.translate('fixedAssets.assetRegisterReport.groupAssetCount', { count: String(count) });
  }

  protected grandTotalAssetsLabel(): string {
    return this.i18n.translate('fixedAssets.assetRegisterReport.grandTotalAssets', {
      count: String(this.grandTotals().count),
    });
  }

  protected reportStatusLabel(row: AssetRegisterReportRowDto): string {
    const status = String(row.status);
    if (status === String(FixedAssetStatus.Active) || status === 'Active') {
      return this.i18n.translate('fixedAssets.assetRegisterReport.statusShortActive');
    }
    if (status === String(FixedAssetStatus.UnderMaintenance) || status === 'UnderMaintenance') {
      return this.i18n.translate('fixedAssets.assetRegisterReport.statusShortMaintenance');
    }
    return this.i18n.translate(fixedAssetStatusLabelKey(row.status));
  }

  protected reportStatusClass(row: AssetRegisterReportRowDto): string {
    const status = String(row.status);
    if (status === String(FixedAssetStatus.Active) || status === 'Active') {
      return 'fa-badge fa-badge--report-active';
    }
    if (status === String(FixedAssetStatus.UnderMaintenance) || status === 'UnderMaintenance') {
      return 'fa-badge fa-badge--report-maintenance';
    }
    return 'fa-badge';
  }

  protected isGroupCollapsed(key: string): boolean {
    return this.collapsedGroups().has(key);
  }

  protected toggleGroup(key: string): void {
    this.collapsedGroups.update((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected onPrintReport(): void {
    super.printReport();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const flatRows = this.categoryGroups().flatMap((group) => group.rows);
    return mapListRowsToDocument({
      title: this.i18n.translate('fixedAssets.assetRegisterReport.pageTitle'),
      columns: [
        'fixedAssets.assetRegisterReport.colIndex',
        'fixedAssets.assetRegisterReport.colCode',
        'fixedAssets.assetRegisterReport.colName',
        'fixedAssets.assetRegisterReport.colCategory',
        'fixedAssets.assetRegisterReport.colAcquisitionDate',
        'fixedAssets.assetRegisterReport.colAcquisitionCost',
        'fixedAssets.assetRegisterReport.colAccumulated',
        'fixedAssets.assetRegisterReport.colBookValue',
        'fixedAssets.assetRegisterReport.colStatus',
      ].map((key, i) => ({
        key: `col-${i}`,
        header: this.i18n.translate(key),
        order: i,
        visible: true,
      })),
      rows: flatRows.map((r, i) => ({
        cells: [
          String(i + 1),
          r.code,
          this.displayName(r),
          this.i18n.lang() === 'en' ? r.categoryNameEn : r.categoryNameAr,
          this.formatDate(r.acquisitionDate),
          this.formatMoney(r.acquisitionCost),
          this.formatMoney(r.accumulatedDepreciation),
          this.formatMoney(r.bookValue),
          this.reportStatusLabel(r),
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private matchesAppliedFilters(row: AssetRegisterReportRowDto, applied: AppliedReportFilters): boolean {
    if (
      applied.statuses.length &&
      row.status &&
      !applied.statuses.some((status) => fixedAssetStatusMatches(row.status, status))
    ) {
      return false;
    }
    const date = row.acquisitionDate.slice(0, 10);
    if (applied.dateFrom && date && date < applied.dateFrom) return false;
    if (applied.dateTo && date && date > applied.dateTo) return false;
    return true;
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) return err.message;
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('fixedAssets.common.noPermission');
    }
    return this.i18n.translate('fixedAssets.common.loadError');
  }
}
