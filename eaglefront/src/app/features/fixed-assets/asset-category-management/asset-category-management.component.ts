import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, forkJoin, finalize, switchMap } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { AssetCategoriesService } from '../../../core/fixed-assets/asset-categories.service';
import type { AssetCategoryListItemDto } from '../../../core/fixed-assets/asset-category.model';
import {
  authHasFixedAssetsCategoryCreatePermission,
  authHasFixedAssetsCategoryDeletePermission,
  authHasFixedAssetsCategoryEditPermission,
  authHasFixedAssetsCategoryViewPermission,
} from '../../../core/fixed-assets/fixed-assets-permissions';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import { mapListRowsToDocument } from '../../../core/print-export/mappers/list-rows.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  assetCategoryIcon,
  depreciationMethodLabelKey,
  localizedName,
  usefulLifeYearsFromMonths,
} from '../fixed-assets.util';

@Component({
  selector: 'app-asset-category-management',
  imports: [DecimalPipe, TranslatePipe, PrintExportToolbarComponent],
  templateUrl: './asset-category-management.component.html',
  styleUrl: './asset-category-management.component.scss',
})
export class AssetCategoryManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(AssetCategoriesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly loadRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();

  protected override readonly resourceCode = 'fixed-assets.category';
  protected override get reportFileName(): string {
    return 'asset-categories';
  }

  protected readonly pageSizeOptions = [10, 20, 50] as const;
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(10);
  protected readonly loading = signal(false);
  protected readonly rows = signal<AssetCategoryListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly statsRows = signal<AssetCategoryListItemDto[]>([]);
  protected readonly statsTotalCount = signal(0);
  protected readonly rowBusyId = signal<string | null>(null);
  protected readonly filtersOpen = signal(false);

  protected readonly draftSearch = signal('');
  protected readonly appliedSearch = signal('');

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize())));
  protected readonly statTotal = computed(() => this.statsTotalCount() || this.statsRows().length);
  protected readonly statAssets = computed(() => this.statsRows().reduce((sum, row) => sum + row.assetCount, 0));
  protected readonly statAvgLifeYears = computed(() => {
    const rows = this.statsRows();
    if (!rows.length) return '0';
    const avgMonths = rows.reduce((sum, row) => sum + row.defaultUsefulLifeMonths, 0) / rows.length;
    return usefulLifeYearsFromMonths(Math.round(avgMonths));
  });
  protected readonly statMethods = computed(() => {
    const methods = new Set(this.statsRows().map((row) => String(row.depreciationMethod)));
    return methods.size;
  });
  protected readonly showingFrom = computed(() => {
    if (!this.totalCount()) return 0;
    return this.pageIndex() * this.pageSize() + 1;
  });
  protected readonly showingTo = computed(() => {
    if (!this.totalCount()) return 0;
    return Math.min(this.totalCount(), (this.pageIndex() + 1) * this.pageSize());
  });
  protected readonly pageNumbers = computed(() => {
    const total = this.totalPages();
    const current = this.pageIndex() + 1;
    const start = Math.max(1, current - 2);
    const end = Math.min(total, start + 4);
    const adjustedStart = Math.max(1, end - 4);
    const pages: number[] = [];
    for (let page = adjustedStart; page <= end; page += 1) pages.push(page);
    return pages;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'asset-category-management-perm-0');
      }
    });

    super();
    this.loadRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          this.loading.set(true);
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize(),
              search: this.appliedSearch() || null,
              includeInactive: true,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.rows.set(res.items ?? []);
          this.totalCount.set(res.totalCount ?? res.items?.length ?? 0);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });

    this.statsRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          const search = this.appliedSearch() || null;
          return forkJoin({
            total: this.api.listPaged({ pageNumber: 1, pageSize: 1, search, includeInactive: true }),
            sample: this.api.listPaged({ pageNumber: 1, pageSize: 500, search, includeInactive: true }),
          });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ total, sample }) => {
          this.statsRows.set(sample.items ?? []);
          this.statsTotalCount.set(total.totalCount ?? sample.items?.length ?? 0);
        },
        error: () => this.statsRows.set([]),
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasFixedAssetsCategoryViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasFixedAssetsCategoryCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasFixedAssetsCategoryEditPermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasFixedAssetsCategoryDeletePermission(this.auth);
  }

  protected displayName(row: AssetCategoryListItemDto): string {
    return localizedName(this.i18n, row.nameAr, row.nameEn);
  }

  protected methodLabel(row: AssetCategoryListItemDto): string {
    return this.i18n.translate(depreciationMethodLabelKey(row.depreciationMethod));
  }

  protected categoryIcon = assetCategoryIcon;
  protected usefulLifeYears = usefulLifeYearsFromMonths;

  protected toggleFilters(): void {
    this.filtersOpen.update((open) => !open);
  }

  protected applyFilters(): void {
    this.appliedSearch.set(this.draftSearch().trim());
    this.pageIndex.set(0);
    this.refresh();
  }

  protected resetFilters(): void {
    this.draftSearch.set('');
    this.appliedSearch.set('');
    this.pageIndex.set(0);
    this.refresh();
  }

  protected onPageSizeChange(raw: string): void {
    const size = Number(raw);
    if (!this.pageSizeOptions.includes(size as (typeof this.pageSizeOptions)[number])) return;
    this.pageSize.set(size);
    this.pageIndex.set(0);
    this.refresh();
  }

  protected goPage(pageNumber: number): void {
    const index = pageNumber - 1;
    if (index < 0 || index >= this.totalPages()) return;
    this.pageIndex.set(index);
    this.refresh();
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) return;
    void this.router.navigate(['/app/fixed-assets/categories/new']);
  }

  protected openEdit(row: AssetCategoryListItemDto, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/app/fixed-assets/categories', row.publicId, 'edit']);
  }

  protected confirmDelete(row: AssetCategoryListItemDto, event: Event): void {
    event.stopPropagation();
    if (!this.hasDeletePermission()) return;
    if (!globalThis.confirm?.(this.i18n.translate('fixedAssets.common.confirmDelete'))) return;
    this.rowBusyId.set(row.publicId);
    this.api
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshAll(),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected rowBusy(publicId: string): boolean {
    return this.rowBusyId() === publicId;
  }

  protected onPrintReport(): void {
    super.printReport();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    return mapListRowsToDocument({
      title: this.i18n.translate('fixedAssets.categoryManagement.pageTitle'),
      columns: [
        'fixedAssets.categoryManagement.colCategoryName',
        'fixedAssets.categoryForm.fieldDepreciationMethod',
        'fixedAssets.categoryManagement.colUsefulLifeYears',
        'fixedAssets.categoryForm.fieldAssetAccount',
        'fixedAssets.categoryForm.fieldAccumulatedAccount',
        'fixedAssets.categoryForm.fieldExpenseAccount',
      ].map((key, i) => ({
        key: `col-${i}`,
        header: this.i18n.translate(key),
        order: i,
        visible: true,
      })),
      rows: this.rows().map((row) => ({
        cells: [
          this.displayName(row),
          this.methodLabel(row),
          usefulLifeYearsFromMonths(row.defaultUsefulLifeMonths),
          row.assetAccountCode || '—',
          row.accumulatedDepreciationAccountCode || '—',
          row.depreciationExpenseAccountCode || '—',
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private ensureUserThenLoad(): void {
    if (this.auth.user()) {
      this.refreshAll();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.refreshAll(),
      error: () => this.refreshAll(),
    });
  }

  private refreshAll(): void {
    if (!this.hasViewPermission()) return;
    this.statsRequest.next();
    this.refresh();
  }

  private refresh(): void {
    if (!this.hasViewPermission()) return;
    this.loadRequest.next();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) return err.message;
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('fixedAssets.common.noPermission');
    }
    return this.i18n.translate('fixedAssets.common.loadError');
  }
}
