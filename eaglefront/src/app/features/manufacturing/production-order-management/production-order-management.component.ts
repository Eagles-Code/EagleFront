import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Observable, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { BranchesService } from '../../../core/branches/branches.service';
import type { BranchListItemDto } from '../../../core/models/branch.model';
import type { ProductLookupItem } from '../../../core/models/product.model';
import {
  ProductionOrderStatus,
  type ProductionOrderListItemDto,
  type ProductionOrderStatusValue,
} from '../../../core/manufacturing/production-order.model';
import { resolveProductionOrderErrorKey } from '../../../core/manufacturing/production-order-error.util';
import {
  authHasProductionOrderApprovePermission,
  authHasProductionOrderCreatePermission,
  authHasProductionOrderDeletePermission,
  authHasProductionOrderEditPermission,
  authHasProductionOrderViewPermission,
} from '../../../core/manufacturing/production-order-permissions';
import { ProductionOrdersService } from '../../../core/manufacturing/production-orders.service';
import { ProductsService } from '../../../core/products/products.service';
import { FormsModule } from '@angular/forms';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import {
  PRODUCTION_ORDER_STATUS_FILTERS,
  canCancelProductionOrder,
  canConfirmProductionOrder,
  canEditProductionOrder,
  canReleaseProductionOrder,
  formatProductionOrderDate,
  productionOrderProductName,
  productionOrderStatusBadgeClass,
  productionOrderStatusFilterKey,
  productionOrderStatusLabelKey,
  type ProductionOrderStatusFilter,
} from '../production-order.util';

@Component({
  selector: 'app-production-order-management',
  imports: [TranslatePipe, DecimalPipe, FormsModule, AppDateInputComponent,
    AppPaginationNavComponent,
  ],
  templateUrl: './production-order-management.component.html',
  styleUrl: './production-order-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductionOrderManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ProductionOrdersService);
  private readonly branchesApi = inject(BranchesService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly ProductionOrderStatus = ProductionOrderStatus;
  protected readonly statusFilters = PRODUCTION_ORDER_STATUS_FILTERS;
  protected readonly pageSize = 10;

  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly branchFilter = signal('');
  protected readonly productFilter = signal('');
  protected readonly statusFilter = signal<string>('');
  protected readonly fromDateFilter = signal('');
  protected readonly toDateFilter = signal('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<ProductionOrderListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statDraft = signal<number | null>(null);
  protected readonly statInProgress = signal<number | null>(null);

  protected readonly branches = signal<BranchListItemDto[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx, slice: this.rows() };
    }
    return {
      from: idx * ps + 1,
      to: Math.min(total, (idx + 1) * ps),
      idx,
      slice: this.rows(),
    };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingProductionOrderManagement.noPermission'), 'production-order-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              branchPublicId: this.branchFilter().trim() || null,
              productPublicId: this.productFilter().trim() || null,
              status: this.parseStatusFilter(),
              fromDate: this.fromDateFilter().trim() || null,
              toDate: this.toDateFilter().trim() || null,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result.items ?? []);
          this.totalCount.set(result.totalCount ?? 0);
          this.totalPages.set(result.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveListError(err));
        },
      });

    this.statsRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.statsLoading.set(true);
          const appliedStatus = this.parseStatusFilter();
          const statsQueries: {
            all?: ReturnType<ProductionOrdersService['listPaged']>;
            draft?: ReturnType<ProductionOrdersService['listPaged']>;
            inProgress?: ReturnType<ProductionOrdersService['listPaged']>;
          } = {};
          if (appliedStatus === null || appliedStatus === ProductionOrderStatus.Draft) {
            statsQueries.draft = this.api.listPaged(
              this.buildStatsListQuery(ProductionOrderStatus.Draft),
            );
          }
          if (appliedStatus === null || appliedStatus === ProductionOrderStatus.InProgress) {
            statsQueries.inProgress = this.api.listPaged(
              this.buildStatsListQuery(ProductionOrderStatus.InProgress),
            );
          }
          statsQueries.all = this.api.listPaged(this.buildStatsListQuery());
          if (!statsQueries.draft && !statsQueries.inProgress && !statsQueries.all) {
            this.statTotal.set(0);
            this.statDraft.set(0);
            this.statInProgress.set(0);
            this.statsLoading.set(false);
            return EMPTY;
          }
          return forkJoin(statsQueries).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (counts) => {
          this.statTotal.set(counts.all?.totalCount ?? 0);
          this.statDraft.set(counts.draft?.totalCount ?? 0);
          this.statInProgress.set(counts.inProgress?.totalCount ?? 0);
        },
        error: () => {
          this.statTotal.set(null);
          this.statDraft.set(null);
          this.statInProgress.set(null);
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasProductionOrderViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasProductionOrderCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasProductionOrderEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasProductionOrderApprovePermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasProductionOrderDeletePermission(this.auth);
  }

  protected statusFilterKey = productionOrderStatusFilterKey;
  protected statusLabelKey = productionOrderStatusLabelKey;
  protected statusBadgeClass = productionOrderStatusBadgeClass;
  protected formatDate = formatProductionOrderDate;

  protected displayProductName(row: ProductionOrderListItemDto): string {
    return productionOrderProductName(row, this.i18n.lang());
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected productLabel(p: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${p.code} — ${name}` : name;
  }

  protected rowActionsBlocked(row: ProductionOrderListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected canEditRow(row: ProductionOrderListItemDto): boolean {
    return canEditProductionOrder(row.status) && this.hasEditPermission();
  }

  protected canConfirmRow(row: ProductionOrderListItemDto): boolean {
    return canConfirmProductionOrder(row.status) && this.hasApprovePermission();
  }

  protected canReleaseRow(row: ProductionOrderListItemDto): boolean {
    return canReleaseProductionOrder(row.status) && this.hasApprovePermission();
  }

  protected canCancelRow(row: ProductionOrderListItemDto): boolean {
    return canCancelProductionOrder(row.status) && this.hasDeletePermission();
  }

  protected createOrder(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/production-orders/new']);
  }

  protected openView(row: ProductionOrderListItemDto): void {
    void this.router.navigate(['/app/manufacturing/production-orders', row.publicId]);
  }

  protected openEdit(row: ProductionOrderListItemDto): void {
    if (!this.canEditRow(row)) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/production-orders', row.publicId, 'edit']);
  }

  protected confirmOrder(row: ProductionOrderListItemDto, event: Event): void {
    event.stopPropagation();
    if (!this.canConfirmRow(row)) {
      return;
    }
    const msg = this.i18n.translate('manufacturingProductionOrderManagement.confirmConfirm');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.runRowAction(row.publicId, () => this.api.confirm(row.publicId, true));
  }

  protected releaseOrder(row: ProductionOrderListItemDto, event: Event): void {
    event.stopPropagation();
    if (!this.canReleaseRow(row)) {
      return;
    }
    const msg = this.i18n.translate('manufacturingProductionOrderManagement.confirmRelease');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.runRowAction(row.publicId, () => this.api.release(row.publicId));
  }

  protected cancelOrder(row: ProductionOrderListItemDto, event: Event): void {
    event.stopPropagation();
    if (!this.canCancelRow(row)) {
      return;
    }
    const msg = this.i18n.translate('manufacturingProductionOrderManagement.confirmCancel');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.runRowAction(row.publicId, () => this.api.cancel(row.publicId));
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.searchQuery.set(this.searchInput());
      this.pageIndex.set(0);
      this.refreshData();
    }, 350);
  }

  protected onBranchFilterChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onProductFilterChange(value: string): void {
    this.productFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onStatusFilterChange(value: string): void {
    this.statusFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onFromDateChange(value: string): void {
    this.fromDateFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onToDateChange(value: string): void {
    this.toDateFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.branchFilter.set('');
    this.productFilter.set('');
    this.statusFilter.set('');
    this.fromDateFilter.set('');
    this.toDateFilter.set('');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  protected statDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  private parseStatusFilter(): ProductionOrderStatusValue | null {
    const v = this.statusFilter().trim();
    if (!v) {
      return null;
    }
    const n = Number(v);
    if (PRODUCTION_ORDER_STATUS_FILTERS.includes(n as ProductionOrderStatusFilter)) {
      return n as ProductionOrderStatusValue;
    }
    return null;
  }

  private runRowAction(publicId: string, action: () => Observable<unknown>): void {
    this.rowBusyPublicId.set(publicId);
    action()
      .pipe(
        finalize(() => this.rowBusyPublicId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveListError(err)),
      });
  }

  private ensureUserThenLoad(): void {
    const load = () => {
      if (!this.hasViewPermission()) {
        return;
      }
      forkJoin({
        branches: this.branchesApi.listPaged({ pageNumber: 1, pageSize: 200 }).pipe(
          catchError(() =>
            of({ items: [] as BranchListItemDto[], pageNumber: 1, pageSize: 200, totalCount: 0, totalPages: 0 }),
          ),
        ),
        products: this.productsApi.lookup().pipe(catchError(() => of([] as ProductLookupItem[]))),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(({ branches, products }) => {
          this.branches.set(branches.items ?? []);
          this.products.set(products);
          this.refreshData();
        });
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: load,
      error: load,
    });
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.requestStats();
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  private requestStats(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.statsRequest.next();
  }

  private buildStatsListQuery(statusOverride?: ProductionOrderStatusValue) {
    return {
      pageNumber: 1,
      pageSize: 1,
      search: this.searchQuery() || null,
      branchPublicId: this.branchFilter().trim() || null,
      productPublicId: this.productFilter().trim() || null,
      status: statusOverride ?? this.parseStatusFilter(),
      fromDate: this.fromDateFilter().trim() || null,
      toDate: this.toDateFilter().trim() || null,
    };
  }

  private resolveListError(err: unknown): string {
    const key = resolveProductionOrderErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('manufacturingProductionOrderManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
