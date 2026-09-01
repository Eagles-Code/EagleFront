import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, finalize, forkJoin, of, switchMap } from 'rxjs';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { AssetCategoriesService } from '../../../core/fixed-assets/asset-categories.service';
import type { AssetCategoryLookupDto } from '../../../core/fixed-assets/asset-category.model';
import type { AssetDashboardDto, FixedAssetListItemDto } from '../../../core/fixed-assets/fixed-asset.model';
import {
  authHasFixedAssetsAssetCreatePermission,
  authHasFixedAssetsAssetViewPermission,
} from '../../../core/fixed-assets/fixed-assets-permissions';
import { FixedAssetsService } from '../../../core/fixed-assets/fixed-assets.service';
import { BranchesService } from '../../../core/branches/branches.service';
import { mapListRowsToDocument } from '../../../core/print-export/mappers/list-rows.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import type { BranchListItemDto } from '../../../core/models/branch.model';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  FIXED_ASSET_STATUS_FILTERS,
  fixedAssetIcon,
  fixedAssetStatusBadgeClass,
  fixedAssetStatusFilterKey,
  fixedAssetStatusLabelKey,
  formatFixedAssetDate,
  localizedName,
  personInitials,
  type FixedAssetStatusFilter,
} from '../fixed-assets.util';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-fixed-asset-management',
  standalone: true,
  imports: [
    FormsModule,
    TranslatePipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './fixed-asset-management.component.html',
  styleUrl: './fixed-asset-management.component.scss',
})
export class FixedAssetManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(FixedAssetsService);
  private readonly categoriesApi = inject(AssetCategoriesService);
  private readonly branchesApi = inject(BranchesService);
  private readonly costCentersApi = inject(CostCentersService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly listRequest = new Subject<void>();

  protected override readonly resourceCode = 'fixed-assets.asset';
  protected override get reportFileName(): string {
    return 'fixed-assets-register';
  }

  protected readonly statusFilters = FIXED_ASSET_STATUS_FILTERS;
  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly rows = signal<FixedAssetListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly dashboard = signal<AssetDashboardDto | null>(null);
  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly categories = signal<AssetCategoryLookupDto[]>([]);
  protected readonly costCenters = signal<CostCenterLookupDto[]>([]);
  protected readonly addMenuOpen = signal(false);
  protected readonly rowMenuId = signal<string | null>(null);

  protected readonly draftBranchId = signal('');
  protected readonly draftCategoryId = signal('');
  protected readonly draftCostCenterId = signal('');
  protected readonly draftStatusFilter = signal<FixedAssetStatusFilter>('all');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedBranchId = signal('');
  protected readonly appliedCategoryId = signal('');
  protected readonly appliedCostCenterId = signal('');
  protected readonly appliedStatusFilter = signal<FixedAssetStatusFilter>('all');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize)));
  protected readonly showingFrom = computed(() => {
    if (!this.totalCount()) return 0;
    return this.pageIndex() * this.pageSize + 1;
  });
  protected readonly showingTo = computed(() => {
    if (!this.totalCount()) return 0;
    return Math.min(this.totalCount(), (this.pageIndex() + 1) * this.pageSize);
  });
  protected readonly menuLayerOpen = computed(() => this.addMenuOpen() || this.rowMenuId() !== null);

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'fixed-asset-management-perm-0');
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          this.loading.set(true);
          const statusFilter = this.appliedStatusFilter();
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: this.appliedBranchId() || null,
              assetCategoryPublicId: this.appliedCategoryId() || null,
              costCenterPublicId: this.appliedCostCenterId() || null,
              status: statusFilter === 'all' ? null : statusFilter,
              fromUtc,
              toUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.rows.set(res.items ?? []);
          this.totalCount.set(res.totalCount ?? 0);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected closeMenus(): void {
    this.addMenuOpen.set(false);
    this.rowMenuId.set(null);
  }

  protected hasViewPermission(): boolean {
    return authHasFixedAssetsAssetViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasFixedAssetsAssetCreatePermission(this.auth);
  }

  protected statusFilterKey = fixedAssetStatusFilterKey;
  protected statusLabel = fixedAssetStatusLabelKey;
  protected statusClass = fixedAssetStatusBadgeClass;
  protected assetIcon = fixedAssetIcon;
  protected personInitials = personInitials;
  protected formatDate = (d: string) => formatFixedAssetDate(this.i18n, d);
  protected formatMoney = (v: number) => this.currencyFormat.format(v);
  protected displayName = (row: FixedAssetListItemDto) => localizedName(this.i18n, row.nameAr, row.nameEn);

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected categoryLabel(c: AssetCategoryLookupDto): string {
    return this.i18n.lang() === 'en' ? c.nameEn || c.nameAr : c.nameAr || c.nameEn;
  }

  protected categoryName(row: FixedAssetListItemDto): string {
    return this.i18n.lang() === 'en' ? row.categoryNameEn : row.categoryNameAr;
  }

  protected custodianName(row: FixedAssetListItemDto): string | null {
    const name = localizedName(this.i18n, row.custodianNameAr, row.custodianNameEn);
    return name === '—' ? null : name;
  }

  protected costCenterLabel(cc: CostCenterLookupDto): string {
    const name = this.i18n.lang() === 'en' ? cc.nameEn || cc.nameAr : cc.nameAr || cc.nameEn;
    return `${cc.code} — ${name}`;
  }

  protected statusFilterOptionValue(filter: FixedAssetStatusFilter): string {
    return String(filter);
  }

  protected onDraftStatusChange(raw: string): void {
    if (raw === 'all') {
      this.draftStatusFilter.set('all');
      return;
    }
    this.draftStatusFilter.set(Number(raw) as FixedAssetStatusFilter);
  }

  protected toggleAddMenu(event: Event): void {
    event.stopPropagation();
    this.addMenuOpen.update((open) => !open);
    this.rowMenuId.set(null);
  }

  protected toggleRowMenu(publicId: string, event: Event): void {
    event.stopPropagation();
    this.rowMenuId.update((current) => (current === publicId ? null : publicId));
    this.addMenuOpen.set(false);
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
    this.appliedBranchId.set(this.draftBranchId());
    this.appliedCategoryId.set(this.draftCategoryId());
    this.appliedCostCenterId.set(this.draftCostCenterId());
    this.appliedStatusFilter.set(this.draftStatusFilter());
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.pageIndex.set(0);
    this.requestLoad();
    this.refreshDashboard();
  }

  protected resetFilters(): void {
    this.draftBranchId.set('');
    this.draftCategoryId.set('');
    this.draftCostCenterId.set('');
    this.draftStatusFilter.set('all');
    this.draftFromDate.set('');
    this.draftToDate.set('');
    this.appliedBranchId.set('');
    this.appliedCategoryId.set('');
    this.appliedCostCenterId.set('');
    this.appliedStatusFilter.set('all');
    this.appliedFromDate.set('');
    this.appliedToDate.set('');
    this.pageIndex.set(0);
    this.requestLoad();
    this.refreshDashboard();
  }

  protected goPage(pageNumber: number): void {
    const index = pageNumber - 1;
    if (index < 0 || index >= this.totalPages()) return;
    this.pageIndex.set(index);
    this.requestLoad();
  }

  protected createAsset(): void {
    this.addMenuOpen.set(false);
    void this.router.navigate(['/app/fixed-assets/register/new']);
  }

  protected createFromPurchase(): void {
    this.addMenuOpen.set(false);
    void this.router.navigate(['/app/purchases/invoices']);
  }

  protected openAsset(row: FixedAssetListItemDto, event?: Event): void {
    event?.stopPropagation();
    this.rowMenuId.set(null);
    void this.router.navigate(['/app/fixed-assets/register', row.publicId]);
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    return mapListRowsToDocument({
      title: this.i18n.translate('fixedAssets.assetManagement.pageTitle'),
      columns: [
        'fixedAssets.assetManagement.colAssetCode',
        'fixedAssets.common.name',
        'fixedAssets.common.category',
        'fixedAssets.common.acquisitionDate',
        'fixedAssets.assetManagement.colAcquisitionCost',
        'fixedAssets.assetManagement.colNetBookValue',
        'fixedAssets.common.status',
        'fixedAssets.assetManagement.colCustodian',
      ].map((key, i) => ({
        key: `col-${i}`,
        header: this.i18n.translate(key),
        order: i,
        visible: true,
      })),
      rows: this.rows().map((row) => ({
        cells: [
          row.code,
          this.displayName(row),
          this.categoryName(row),
          this.formatDate(row.acquisitionDate),
          String(row.acquisitionCost),
          String(row.bookValue),
          this.i18n.translate(fixedAssetStatusLabelKey(row.status)),
          this.custodianName(row) ?? this.i18n.translate('fixedAssets.assetManagement.custodianEmpty'),
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private ensureUserThenLoad(): void {
    forkJoin({
      branches: this.branchesApi.listPaged({ pageNumber: 1, pageSize: 200 }).pipe(
        catchError(() => of({ items: [] as BranchListItemDto[] })),
      ),
      categories: this.categoriesApi.lookup(false).pipe(catchError(() => of([] as AssetCategoryLookupDto[]))),
      costCenters: this.costCentersApi.lookup(false).pipe(catchError(() => of([] as CostCenterLookupDto[]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, categories, costCenters }) => {
        this.branches.set(branches.items ?? []);
        this.categories.set(categories);
        this.costCenters.set(costCenters);
      });

    this.refreshDashboard();

    if (this.auth.user()?.permissions?.length) {
      this.requestLoad();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.requestLoad(),
      error: () => this.requestLoad(),
    });
  }

  private refreshDashboard(): void {
    const branchPublicId = this.appliedBranchId() || null;
    this.api
      .getDashboard(branchPublicId)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((dashboard) => this.dashboard.set(dashboard));
  }

  private requestLoad(): void {
    if (!this.hasViewPermission()) return;
    this.listRequest.next();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) return err.message;
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('fixedAssets.common.noPermission');
    }
    return this.i18n.translate('fixedAssets.common.loadError');
  }
}
