import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, forkJoin } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { authHasInventoryBalanceViewPermission } from '../../../core/inventory/inventory-balance-permissions';
import { ProductInventorySnapshotService } from '../../../core/inventory/product-inventory-snapshot.service';
import { formatInventoryQty } from '../../../core/inventory/product-inventory-qty.util';
import { BrandsService } from '../../../core/brands/brands.service';
import { CategoriesService } from '../../../core/categories/categories.service';
import { UnitsService } from '../../../core/units/units.service';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BrandLookupItem } from '../../../core/models/brand.model';
import type { CategoryLookupItem } from '../../../core/models/category.model';
import type { UnitLookupItem } from '../../../core/models/unit.model';
import { ProductType, type ProductListItemDto, type ProductTypeValue } from '../../../core/models/product.model';
import { CATALOG_PRODUCT_PERMISSIONS } from '../../../core/products/catalog-product-permissions';
import { ProductsService } from '../../../core/products/products.service';
import { formatPriceForInput } from '../../../core/products/product-pricing.util';
import { bilingualLabel, localizedPair, productDisplayName, productLogoSrc } from '../product.util';

@Component({
  selector: 'app-product-management',
  imports: [TranslatePipe],
  templateUrl: './product-management.component.html',
  styleUrl: './product-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly productsApi = inject(ProductsService);
  private readonly inventorySnapshot = inject(ProductInventorySnapshotService);
  private readonly brandsApi = inject(BrandsService);
  private readonly categoriesApi = inject(CategoriesService);
  private readonly unitsApi = inject(UnitsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly ProductType = ProductType;
  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly includeInactive = signal(true);
  protected readonly categoryFilter = signal('');
  protected readonly brandFilter = signal('');
  protected readonly productTypeFilter = signal<ProductTypeValue | ''>('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<ProductListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly onHandByProductId = signal<Map<string, number>>(new Map());
  protected readonly onHandLoading = signal(false);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statCategories = signal<number | null>(null);

  protected readonly brands = signal<BrandLookupItem[]>([]);
  protected readonly categories = signal<CategoryLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);

  protected readonly lang = this.i18n.lang;

  private readonly categoryByPublicId = computed(() => {
    const map = new Map<string, CategoryLookupItem>();
    for (const item of this.categories()) {
      map.set(item.publicId, item);
    }
    return map;
  });

  private readonly brandByPublicId = computed(() => {
    const map = new Map<string, BrandLookupItem>();
    for (const item of this.brands()) {
      map.set(item.publicId, item);
    }
    return map;
  });

  private readonly unitByPublicId = computed(() => {
    const map = new Map<string, UnitLookupItem>();
    for (const item of this.units()) {
      map.set(item.publicId, item);
    }
    return map;
  });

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

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    if (n <= 0) {
      return [];
    }
    return Array.from({ length: n }, (_, i) => i + 1);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('productManagement.noPermission'), 'product-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const typeFilter = this.productTypeFilter();
          return this.productsApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              includeInactive: this.includeInactive(),
              categoryPublicId: this.categoryFilter() || null,
              includeSubcategoriesOfCategory: true,
              brandPublicId: this.brandFilter() || null,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          const items = result.items ?? [];
          this.rows.set(items);
          this.totalCount.set(result.totalCount ?? 0);
          this.totalPages.set(result.totalPages ?? 0);
          this.loadOnHandForRows(items);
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
          return forkJoin({
            products: this.productsApi.listPaged(this.buildStatsListQuery()),
            categories: this.categoriesApi.lookup({ includeInactive: false }),
          }).pipe(finalize(() => this.statsLoading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ products, categories }) => {
          this.statTotal.set(products.totalCount);
          this.statCategories.set(categories.length);
        },
        error: () => {
          this.statTotal.set(null);
          this.statCategories.set(null);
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
    return this.can(CATALOG_PRODUCT_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return this.can(CATALOG_PRODUCT_PERMISSIONS.edit);
  }

  protected hasCreatePermission(): boolean {
    return this.can(CATALOG_PRODUCT_PERMISSIONS.create);
  }

  protected hasDeletePermission(): boolean {
    return this.can(CATALOG_PRODUCT_PERMISSIONS.delete);
  }

  private can(permission: string): boolean {
    return this.auth.hasPermission(permission) || this.auth.tokenHasPermission(permission);
  }

  protected rowActionsBlocked(row: ProductListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected logoSrc(row: ProductListItemDto): string | null {
    return productLogoSrc(row.logoUrl);
  }

  protected formatPrice(value: number): string {
    return formatPriceForInput(value);
  }

  protected showOnHandColumn(): boolean {
    return authHasInventoryBalanceViewPermission(this.auth);
  }

  protected onHandQty(row: ProductListItemDto): string {
    const total = this.onHandByProductId().get(row.publicId);
    if (total === undefined) {
      return this.onHandLoading() ? '…' : '—';
    }
    const lang = this.lang() === 'ar' ? 'ar' : 'en';
    return formatInventoryQty(total, lang);
  }

  private loadOnHandForRows(rows: readonly ProductListItemDto[]): void {
    if (!this.showOnHandColumn() || rows.length === 0) {
      this.onHandByProductId.set(new Map());
      this.onHandLoading.set(false);
      return;
    }
    this.onHandLoading.set(true);
    this.inventorySnapshot
      .loadOnHandTotalsByProductIds(rows.map((r) => r.publicId))
      .pipe(finalize(() => this.onHandLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (map) => this.onHandByProductId.set(map),
        error: () => this.onHandByProductId.set(new Map()),
      });
  }

  protected rowName(row: ProductListItemDto): string {
    return productDisplayName(row, this.lang());
  }

  protected categoryLabel(row: ProductListItemDto): string {
    return (
      this.relatedLabel(row.categoryNameAr, row.categoryNameEn, row.categoryPublicId, this.categoryByPublicId()) ??
      '—'
    );
  }

  protected brandLabel(row: ProductListItemDto): string {
    if (!row.brandPublicId) {
      return '—';
    }
    return (
      this.relatedLabel(row.brandNameAr, row.brandNameEn, row.brandPublicId, this.brandByPublicId()) ?? '—'
    );
  }

  protected unitLabel(row: ProductListItemDto): string {
    return (
      this.relatedLabel(row.baseUnitNameAr, row.baseUnitNameEn, row.baseUnitPublicId, this.unitByPublicId()) ?? '—'
    );
  }

  protected categoryOptionLabel(c: CategoryLookupItem): string {
    return bilingualLabel(c.nameAr, c.nameEn, this.lang());
  }

  protected brandOptionLabel(b: BrandLookupItem): string {
    return bilingualLabel(b.nameAr, b.nameEn, this.lang());
  }

  protected productTypeLabel(type: ProductTypeValue): string {
    const keys: Record<ProductTypeValue, string> = {
      [ProductType.StockItem]: 'productManagement.productTypeStockItem',
      [ProductType.Service]: 'productManagement.productTypeService',
      [ProductType.RawMaterial]: 'productManagement.productTypeRawMaterial',
      [ProductType.FinishedGood]: 'productManagement.productTypeFinishedGood',
      [ProductType.Consumable]: 'productManagement.productTypeConsumable',
      [ProductType.Asset]: 'productManagement.productTypeAsset',
    };
    return this.i18n.translate(keys[type] ?? 'productManagement.productTypeStockItem');
  }

  protected openEdit(row: ProductListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/products/products', row.publicId, 'edit']);
  }

  protected addProduct(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/products/products/new');
  }

  protected confirmDelete(row: ProductListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('productManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.productsApi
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

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onCategoryFilterChange(value: string): void {
    this.categoryFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onBrandFilterChange(value: string): void {
    this.brandFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onProductTypeFilterChange(value: string): void {
    this.productTypeFilter.set(value === '' ? '' : (Number(value) as ProductTypeValue));
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.includeInactive.set(true);
    this.categoryFilter.set('');
    this.brandFilter.set('');
    this.productTypeFilter.set('');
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
      this.loadLookups();
      if (this.hasViewPermission()) {
        this.refreshData();
      }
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

  private loadLookups(): void {
    this.brandsApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.brands.set(items),
      error: () => this.brands.set([]),
    });
    this.categoriesApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.categories.set(items),
      error: () => this.categories.set([]),
    });
    this.unitsApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.units.set(items),
      error: () => this.units.set([]),
    });
  }

  private relatedLabel(
    nameAr: string | null | undefined,
    nameEn: string | null | undefined,
    publicId: string | null | undefined,
    lookup: Map<string, { nameAr: string; nameEn: string }>,
  ): string | null {
    const fromApi = localizedPair(nameAr, nameEn, this.lang());
    if (fromApi !== '—') {
      return fromApi;
    }
    const id = publicId?.trim();
    if (!id) {
      return null;
    }
    const item = lookup.get(id);
    if (!item) {
      return null;
    }
    return bilingualLabel(item.nameAr, item.nameEn, this.lang());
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
    return {
      pageNumber: 1,
      pageSize: 1,
      search: this.searchQuery() || null,
      includeInactive: this.includeInactive(),
      categoryPublicId: this.categoryFilter() || null,
      includeSubcategoriesOfCategory: true,
      brandPublicId: this.brandFilter() || null,
    };
  }

  private resolveListError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('productManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
