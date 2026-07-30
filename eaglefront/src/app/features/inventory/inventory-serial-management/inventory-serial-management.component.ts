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
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  inventorySerialDisplayChipKind,
  inventorySerialDisplayLabelKey,
  inventorySerialStatusLabelKey,
} from '../../../core/inventory/inventory-serial-dto-normalize';
import {
  InventorySerialStatus,
  type InventorySerialDisplayRow,
  type InventorySerialListItemDto,
  type InventorySerialStatusValue,
} from '../../../core/inventory/inventory-serial.model';
import {
  authHasInventorySerialRegisterPermission,
  authHasInventorySerialViewPermission,
} from '../../../core/inventory/inventory-serial-permissions';
import { InventorySerialsService } from '../../../core/inventory/inventory-serials.service';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';

const STATS_PAGE_SIZE = 200;
const MAX_STATS_PAGES = 10;

interface StatusDistributionRow {
  displayLabelKey: string;
  labelKey: string;
  count: number;
  percent: number;
  barClass: string;
}

@Component({
  selector: 'app-inventory-serial-management',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './inventory-serial-management.component.html',
  styleUrl: './inventory-serial-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventorySerialManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly serialsApi = inject(InventorySerialsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();

  protected readonly InventorySerialStatus = InventorySerialStatus;
  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);

  protected readonly draftWarehouseId = signal('');
  protected readonly draftProductId = signal('');
  protected readonly draftProductSearch = signal('');
  protected readonly draftSerialNo = signal('');
  protected readonly draftStatus = signal<string>('');
  protected readonly productPickerOpen = signal(false);

  protected readonly appliedWarehouseId = signal('');
  protected readonly appliedProductId = signal('');
  protected readonly appliedSerialNo = signal('');
  protected readonly appliedStatus = signal<InventorySerialStatusValue | null>(null);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly exportNotice = signal<string | null>(null);
  protected readonly rows = signal<InventorySerialListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statInStock = signal<number | null>(null);
  protected readonly statDamaged = signal<number | null>(null);
  protected readonly statsItems = signal<InventorySerialListItemDto[]>([]);
  protected readonly detailRow = signal<InventorySerialDisplayRow | null>(null);

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly products = signal<ProductLookupItem[]>([]);

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.draftProductSearch().trim().toLowerCase();
    const list = this.products();
    if (!q) {
      return list.slice(0, 12);
    }
    return list
      .filter((p) => {
        const hay = `${p.code} ${p.nameAr} ${p.nameEn} ${p.sku ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 12);
  });

  protected readonly displayRows = computed((): InventorySerialDisplayRow[] => {
    const whMap = new Map(
      this.warehouses().map((w) => [normalizeGuidString(w.publicId), w] as const),
    );
    const prodMap = new Map(
      this.products().map((p) => [normalizeGuidString(p.publicId), p] as const),
    );
    const langEn = this.i18n.lang() === 'en';
    return this.rows().map((row) => {
      const wh = whMap.get(normalizeGuidString(row.warehousePublicId));
      const prod = prodMap.get(normalizeGuidString(row.productPublicId));
      const warehouseLabel = wh
        ? langEn
          ? wh.nameEn || wh.code
          : wh.nameAr || wh.code
        : row.warehouseNameEn || row.warehouseNameAr || row.warehouseCode || '—';
      const productPrimary = prod
        ? langEn
          ? prod.nameEn || prod.code
          : prod.nameAr || prod.code
        : row.productNameEn || row.productNameAr || row.productCode;
      const productSecondary = prod
        ? langEn
          ? prod.nameAr
          : prod.nameEn || row.productNameEn
        : row.productNameAr || row.productNameEn;
      return {
        ...row,
        warehouseLabel,
        productLabel: productPrimary,
        productLabelSecondary: productSecondary,
        statusLabelKey: inventorySerialStatusLabelKey(row.status),
        displayStatusLabelKey: inventorySerialDisplayLabelKey(row.status, row.lastMovementType),
      };
    });
  });

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.displayRows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    if (n <= 0) {
      return [];
    }
    const maxButtons = 7;
    if (n <= maxButtons) {
      return Array.from({ length: n }, (_, i) => i + 1);
    }
    const current = this.pageSlice().idx + 1;
    const start = Math.max(1, current - 2);
    const end = Math.min(n, start + maxButtons - 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });

  protected readonly statusDistribution = computed((): StatusDistributionRow[] => {
    const items = this.statsItems();
    if (items.length === 0) {
      return [];
    }
    const counts = new Map<string, number>();
    for (const row of items) {
      const key = inventorySerialDisplayLabelKey(row.status, row.lastMovementType);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const total = items.length;
    const order = [
      'inventorySerialManagement.statusInStock',
      'inventorySerialManagement.statusTransferred',
      'inventorySerialManagement.statusSold',
      'inventorySerialManagement.statusReturnedForService',
      'inventorySerialManagement.statusScrapped',
    ];
    return order
      .filter((labelKey) => (counts.get(labelKey) ?? 0) > 0)
      .map((displayLabelKey) => {
        const count = counts.get(displayLabelKey) ?? 0;
        return {
          displayLabelKey,
          labelKey: displayLabelKey,
          count,
          percent: total > 0 ? Math.round((count / total) * 100) : 0,
          barClass: this.displayStatusBarClass(displayLabelKey),
        };
      });
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventorySerialManagement.noPermission'), 'inventory-serial-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          return this.serialsApi
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              warehousePublicId: this.appliedWarehouseId() || null,
              productPublicId: this.appliedProductId() || null,
              serialNo: this.appliedSerialNo() || null,
              status: this.appliedStatus(),
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveError(err));
        },
      });

    this.statsRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.statsLoading.set(true);
          const query = {
            pageSize: STATS_PAGE_SIZE,
            warehousePublicId: this.appliedWarehouseId() || null,
            productPublicId: this.appliedProductId() || null,
            serialNo: this.appliedSerialNo() || null,
            status: this.appliedStatus(),
          };
          return this.serialsApi.listPaged({ pageNumber: 1, ...query }).pipe(
            switchMap((first) => {
              const pages = Math.min(first.totalPages ?? 0, MAX_STATS_PAGES);
              if (pages <= 1) {
                return of(first.items ?? []);
              }
              const rest = Array.from({ length: pages - 1 }, (_, i) =>
                this.serialsApi.listPaged({ pageNumber: i + 2, ...query }),
              );
              return forkJoin(rest).pipe(
                map((results) => [
                  ...(first.items ?? []),
                  ...results.flatMap((r) => r.items ?? []),
                ]),
              );
            }),
            catchError(() => of([] as InventorySerialListItemDto[])),
            finalize(() => this.statsLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (items) => {
          this.statsItems.set(items);
          const total = this.totalCount() > 0 ? this.totalCount() : items.length;
          this.statTotal.set(total);
          this.statInStock.set(
            items.filter((r) => r.status === InventorySerialStatus.InStock).length,
          );
          this.statDamaged.set(
            items.filter((r) => r.status === InventorySerialStatus.Scrapped).length,
          );
        },
        error: () => {
          this.statsItems.set([]);
          this.statTotal.set(null);
          this.statInStock.set(null);
          this.statDamaged.set(null);
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasInventorySerialViewPermission(this.auth);
  }

  protected hasRegisterPermission(): boolean {
    return authHasInventorySerialRegisterPermission(this.auth);
  }

  protected onDraftWarehouseChange(value: string): void {
    this.draftWarehouseId.set(value);
  }

  protected onDraftSerialNoInput(value: string): void {
    this.draftSerialNo.set(value);
  }

  protected onDraftStatusChange(value: string): void {
    this.draftStatus.set(value);
  }

  protected onDraftProductSearchInput(value: string): void {
    this.draftProductSearch.set(value);
    this.draftProductId.set('');
    this.productPickerOpen.set(true);
  }

  protected selectProduct(p: ProductLookupItem): void {
    this.draftProductId.set(p.publicId);
    this.draftProductSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
  }

  protected clearProductFilter(): void {
    this.draftProductId.set('');
    this.draftProductSearch.set('');
    this.productPickerOpen.set(false);
  }

  protected closeProductPicker(): void {
    this.productPickerOpen.set(false);
  }

  protected applyFilters(): void {
    const statusRaw = this.draftStatus().trim();
    let status: InventorySerialStatusValue | null = null;
    if (statusRaw) {
      const n = Number(statusRaw);
      if (Number.isFinite(n) && n >= 1 && n <= 4) {
        status = n as InventorySerialStatusValue;
      }
    }
    this.appliedWarehouseId.set(this.draftWarehouseId());
    this.appliedProductId.set(this.draftProductId());
    this.appliedSerialNo.set(this.draftSerialNo().trim());
    this.appliedStatus.set(status);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  protected openDetail(row: InventorySerialDisplayRow): void {
    this.detailRow.set(row);
  }

  protected closeDetail(): void {
    this.detailRow.set(null);
  }

  protected onExportClick(): void {
    this.exportNotice.set(this.i18n.translate('inventorySerialManagement.exportSoon'));
  }

  protected dismissExportNotice(): void {
    this.exportNotice.set(null);
  }

  protected statusChipClassForRow(row: InventorySerialDisplayRow): string {
    return this.chipClassFromKind(
      inventorySerialDisplayChipKind(row.status, row.lastMovementType),
    );
  }

  protected displayStatusBarClass(displayLabelKey: string): string {
    switch (displayLabelKey) {
      case 'inventorySerialManagement.statusSold':
        return 'ism-dist__bar--sold';
      case 'inventorySerialManagement.statusScrapped':
        return 'ism-dist__bar--damaged';
      case 'inventorySerialManagement.statusTransferred':
        return 'ism-dist__bar--transit';
      case 'inventorySerialManagement.statusReturnedForService':
        return 'ism-dist__bar--transit';
      default:
        return 'ism-dist__bar--stock';
    }
  }

  private chipClassFromKind(kind: 'stock' | 'sold' | 'damaged' | 'transit'): string {
    switch (kind) {
      case 'sold':
        return 'ism-status--sold';
      case 'damaged':
        return 'ism-status--damaged';
      case 'transit':
        return 'ism-status--transit';
      default:
        return 'ism-status--stock';
    }
  }

  protected statCountDisplay(value: number | null): string {
    if (value === null || this.statsLoading()) {
      return '—';
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return value.toLocaleString(locale);
  }

  protected productOptionLabel(p: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${name} (${p.code})` : name;
  }

  protected warehouseOptionLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected formatDate(iso: string | null): string {
    if (!iso) {
      return '—';
    }
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      return '—';
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  protected rowTrackKey(row: InventorySerialDisplayRow): string {
    return row.publicId || `${row.serialNo}-${row.warehousePublicId}-${row.productPublicId}`;
  }

  private ensureUserThenLoad(): void {
    const loadLookups = () => {
      forkJoin({
        warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
        products: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: ({ warehouses, products }) => {
            this.warehouses.set(warehouses);
            this.products.set(products);
          },
        });
    };

    const loadData = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };

    loadLookups();
    const u = this.auth.user();
    if (u?.permissions?.length) {
      loadData();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: loadData,
      error: loadData,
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

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('inventorySerialManagement.errorForbidden');
      }
      if (err.status === 404) {
        return this.i18n.translate('login.errors.network');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
