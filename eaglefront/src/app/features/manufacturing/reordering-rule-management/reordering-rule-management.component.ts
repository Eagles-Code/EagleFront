import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { DecimalFormatPipe } from '../../../core/currency';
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
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { resolveReorderingRuleErrorKey } from '../../../core/manufacturing/reordering-rule-error.util';
import {
  ReorderingActionType,
  ReorderingTriggerMode,
  type ReorderingActionTypeValue,
  type ReorderingRuleListItemDto,
  type ReorderingTriggerModeValue,
} from '../../../core/manufacturing/reordering-rule.model';
import {
  authHasReorderingRuleCreatePermission,
  authHasReorderingRuleDeletePermission,
  authHasReorderingRuleEditPermission,
  authHasReorderingRuleViewPermission,
} from '../../../core/manufacturing/reordering-rule-permissions';
import { ReorderingRulesService } from '../../../core/manufacturing/reordering-rules.service';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';

@Component({
  selector: 'app-reordering-rule-management',
  imports: [TranslatePipe, DecimalPipe,
    AppPaginationNavComponent,
  
    DecimalFormatPipe,
  ],
  templateUrl: './reordering-rule-management.component.html',
  styleUrl: './reordering-rule-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReorderingRuleManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly rulesApi = inject(ReorderingRulesService);
  private readonly productsApi = inject(ProductsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly ReorderingActionType = ReorderingActionType;
  protected readonly ReorderingTriggerMode = ReorderingTriggerMode;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly productFilter = signal('');
  protected readonly warehouseFilter = signal('');
  protected readonly includeInactive = signal(true);
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<ReorderingRuleListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statActive = signal<number | null>(null);

  protected readonly products = signal<ProductLookupItem[]>([]);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);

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
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingReorderingRules.noPermission'), 'reordering-rule-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const productId = this.productFilter().trim();
          const warehouseId = this.warehouseFilter().trim();
          return this.rulesApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              productPublicId: productId || null,
              warehousePublicId: warehouseId || null,
              includeInactive: this.includeInactive(),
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
          const base = this.buildStatsListQuery();
          return forkJoin({
            all: this.rulesApi.listPaged({ ...base, includeInactive: true }),
            active: this.rulesApi.listPaged({ ...base, includeInactive: false }),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ all, active }) => {
          this.statTotal.set(all.totalCount);
          this.statActive.set(active.totalCount);
        },
        error: () => {
          this.statTotal.set(null);
          this.statActive.set(null);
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
    return authHasReorderingRuleViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasReorderingRuleEditPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasReorderingRuleCreatePermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasReorderingRuleDeletePermission(this.auth);
  }

  protected displayProduct(row: ReorderingRuleListItemDto): string {
    const name = this.i18n.lang() === 'en' ? row.productNameEn : row.productNameAr;
    return row.productCode ? `${row.productCode} — ${name}` : name;
  }

  protected displayWarehouse(row: ReorderingRuleListItemDto): string {
    return this.i18n.lang() === 'en' ? row.warehouseNameEn : row.warehouseNameAr;
  }

  protected actionTypeLabelKey(actionType: ReorderingActionTypeValue): string {
    return actionType === ReorderingActionType.CreatePurchaseRequest
      ? 'manufacturingReorderingRules.actionBuy'
      : 'manufacturingReorderingRules.actionManufacture';
  }

  protected triggerModeLabelKey(triggerMode: ReorderingTriggerModeValue): string {
    return triggerMode === ReorderingTriggerMode.Automatic
      ? 'manufacturingReorderingRules.triggerAutomatic'
      : 'manufacturingReorderingRules.triggerManual';
  }

  protected rowActionsBlocked(row: ReorderingRuleListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected openEdit(row: ReorderingRuleListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/manufacturing/reordering-rules', row.publicId, 'edit']);
  }

  protected addRule(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/manufacturing/reordering-rules/new');
  }

  protected confirmDelete(row: ReorderingRuleListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('manufacturingReorderingRules.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.rulesApi
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveListError(err)),
      });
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

  protected onProductFilterChange(value: string): void {
    this.productFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onWarehouseFilterChange(value: string): void {
    this.warehouseFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.productFilter.set('');
    this.warehouseFilter.set('');
    this.includeInactive.set(true);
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

  private ensureUserThenLoad(): void {
    const load = () => {
      if (!this.hasViewPermission()) {
        return;
      }
      forkJoin({
        products: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([] as ProductLookupItem[]))),
        warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([] as WarehouseLookupItem[]))),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(({ products, warehouses }) => {
          this.products.set(products);
          this.warehouses.set(warehouses);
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

  private buildStatsListQuery() {
    const productId = this.productFilter().trim();
    const warehouseId = this.warehouseFilter().trim();
    return {
      pageNumber: 1,
      pageSize: 1,
      search: this.searchQuery() || null,
      productPublicId: productId || null,
      warehousePublicId: warehouseId || null,
    };
  }

  private resolveListError(err: unknown): string {
    const key = resolveReorderingRuleErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('manufacturingReorderingRules.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
