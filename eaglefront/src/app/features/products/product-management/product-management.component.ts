import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import {
  AppButtonComponent,
  AppDeleteDialogComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppStatisticCardComponent,
  AppStatusBadgeComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../shared/components';
import { appTableLazyToPageQuery } from '../../../shared/utils/app-table-lazy.util';


@Component({
  selector: 'app-product-management',
  imports: [
    TranslatePipe,
    AppListPageComponent,
    AppStatisticCardComponent,
    AppButtonComponent,
    AppIconButtonComponent,
    AppStatusBadgeComponent,
    AppDeleteDialogComponent,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
  ],
  templateUrl: './product-management.component.html',
  styleUrl: './product-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductManagementComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly productsApi = inject(ProductsService);
  private readonly inventorySnapshot = inject(ProductInventorySnapshotService);
  private readonly brandsApi = inject(BrandsService);
  private readonly categoriesApi = inject(CategoriesService);
  private readonly unitsApi = inject(UnitsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private readonly statsRequest = new Subject<void>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 10,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };

  protected readonly ProductType = ProductType;
  protected readonly includeInactive = signal(true);
  protected readonly categoryFilter = signal('');
  protected readonly brandFilter = signal('');
  protected readonly productTypeFilter = signal<ProductTypeValue | ''>('');

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<ProductListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<ProductListItemDto | null>(null);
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

  protected readonly deleteEntityLabel = computed(() => {
    const row = this.pendingDelete();
    return row?.nameAr || row?.nameEn || row?.code || '';
  });

  protected readonly columns = computed<AppTableColumn[]>(() => {
    const cols: AppTableColumn[] = [
      { field: 'image', header: this.i18n.translate('productManagement.colImage'), minWidth: '4rem', exportable: false },
      { field: 'code', header: this.i18n.translate('productManagement.colCode'), minWidth: '7rem' },
      { field: 'name', header: this.i18n.translate('productManagement.colName'), minWidth: '12rem' },
      { field: 'sku', header: this.i18n.translate('productManagement.colSku'), minWidth: '7rem' },
      { field: 'category', header: this.i18n.translate('productManagement.colCategory'), minWidth: '9rem' },
      { field: 'brand', header: this.i18n.translate('productManagement.colBrand'), minWidth: '8rem' },
      { field: 'unit', header: this.i18n.translate('productManagement.colUnit'), minWidth: '7rem' },
      { field: 'purchasePrice', header: this.i18n.translate('productManagement.colPurchasePrice'), align: 'end', minWidth: '8rem' },
      { field: 'salePrice', header: this.i18n.translate('productManagement.colSalePrice'), align: 'end', minWidth: '8rem' },
    ];
    if (this.showOnHandColumn()) {
      cols.push({ field: 'onHandQty', header: this.i18n.translate('productManagement.colOnHandQty'), align: 'end', minWidth: '7rem' });
    }
    cols.push({ field: 'isActive', header: this.i18n.translate('productManagement.colStatus'), minWidth: '8rem' });
    return cols;
  });

  constructor() {
    this.listRequest
      .pipe(
        switchMap((event) => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          this.error.set(null);
          this.lastLazy = event;
          const q = appTableLazyToPageQuery(event);
          return this.productsApi
            .listPaged({
              pageNumber: q.pageNumber,
              pageSize: q.pageSize,
              search: q.search || null,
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
          this.loadOnHandForRows(items);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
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
            products: this.productsApi.listPaged({ pageNumber: 1, pageSize: 1, includeInactive: true }),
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

  protected askDelete(row: ProductListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    this.pendingDelete.set(row);
    this.deleteVisible.set(true);
  }

  protected executeDelete(): void {
    const row = this.pendingDelete();
    if (!row || !this.hasDeletePermission()) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.productsApi
      .delete(row.publicId)
      .pipe(
        finalize(() => {
          this.rowBusyPublicId.set(null);
          this.deleteVisible.set(false);
          this.pendingDelete.set(null);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(this.resolveListError(err)),
      });
  }

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  protected onIncludeInactiveChange(checked: boolean): void {
    this.includeInactive.set(checked);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onCategoryFilterChange(value: string): void {
    this.categoryFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onBrandFilterChange(value: string): void {
    this.brandFilter.set(value);
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected onProductTypeFilterChange(value: string): void {
    this.productTypeFilter.set(value === '' ? '' : (Number(value) as ProductTypeValue));
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  protected refresh(): void {
    this.includeInactive.set(true);
    this.categoryFilter.set('');
    this.brandFilter.set('');
    this.productTypeFilter.set('');
    this.listRequest.next({ ...this.lastLazy, first: 0, globalFilter: '', filters: {} });
    this.requestStats();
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
    this.listRequest.next(this.lastLazy);
  }

  private requestStats(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.statsRequest.next();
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
