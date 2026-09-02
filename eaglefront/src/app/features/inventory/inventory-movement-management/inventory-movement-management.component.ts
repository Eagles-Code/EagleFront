import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { I18nService } from '../../../core/i18n/i18n.service';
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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  InventoryMovementsAggregator,
  MOVEMENTS_MAX_PRODUCTS_WARN,
} from '../../../core/inventory/inventory-movements-aggregator';
import type { InventoryMovementDisplayRow } from '../../../core/inventory/inventory-movement.model';
import type { InventoryMovementListItemDto } from '../../../core/inventory/inventory-movement.model';
import { authHasInventoryMovementViewPermission, authHasInventoryMovementViewAllWarehousesPermission } from '../../../core/inventory/inventory-movement-permissions';
import { InventoryMovementsService } from '../../../core/inventory/inventory-movements.service';
import { mapListRowsToDocument } from '../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import {
  buildInventoryMovementReferenceI18n,
  inventoryMovementReferenceLabel,
  inventoryMovementReferenceLink,
} from '../../../core/inventory/inventory-movement-reference.util';
import {
  movementBadgeTone,
  movementTypeI18nKey,
} from '../../../core/inventory/inventory-movement-type.util';
import type { ProductLookupItem } from '../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { ReportCurrencyService } from '../../accounting-reports/report-currency.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';

interface ChartDayBucket {
  label: string;
  incoming: number;
  outgoing: number;
}

interface LoadMovementsPageResult {
  items: InventoryMovementListItemDto[];
  productCount: number;
  tooManyProducts: boolean;
  serverPaged: boolean;
  totalCount?: number;
  totalPages?: number;
}

@Component({
  selector: 'app-inventory-movement-management',
  imports: [
    FormsModule,
    TranslatePipe, RouterLink, PrintExportToolbarComponent,
    AppPaginationNavComponent,
    AppDateInputComponent,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './inventory-movement-management.component.html',
  styleUrl: './inventory-movement-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryMovementManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly aggregator = inject(InventoryMovementsAggregator);
  private readonly movementsApi = inject(InventoryMovementsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'inventory.movement';

  protected override get reportFileName(): string {
    return 'inventory-movements';
  }

  private readonly route = inject(ActivatedRoute);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly currencyFormat = inject(CurrencyFormatService);

  private readonly loadRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);

  protected readonly draftWarehouseId = signal('');
  protected readonly draftProductId = signal('');
  protected readonly draftProductSearch = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly productPickerOpen = signal(false);

  protected readonly appliedWarehouseId = signal('');
  protected readonly appliedProductId = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly loading = signal(false);
  protected readonly warnManyProducts = signal(false);
  protected readonly productCountLoaded = signal(0);
  protected readonly mergedRows = signal<InventoryMovementListItemDto[]>([]);
  protected readonly serverTotalCount = signal(0);
  protected readonly serverTotalPages = signal(0);

  protected readonly allWarehousesMode = computed(
    () => !this.appliedWarehouseId().trim() && this.hasViewAllWarehousesPermission(),
  );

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

  protected readonly displayRows = computed((): InventoryMovementDisplayRow[] => {
    const whMap = new Map(
      this.warehouses().map((w) => [normalizeGuidString(w.publicId), w] as const),
    );
    const prodMap = new Map(
      this.products().map((p) => [normalizeGuidString(p.publicId), p] as const),
    );
    const langEn = this.i18n.lang() === 'en';
    return this.mergedRows().map((row) => {
      const wh = whMap.get(normalizeGuidString(row.warehousePublicId));
      const prod = prodMap.get(normalizeGuidString(row.productPublicId));
      const warehouseLabel = wh
        ? langEn
          ? wh.nameEn || wh.code
          : wh.nameAr || wh.code
        : row.warehouseCode || '—';
      const productPrimary = prod
        ? langEn
          ? prod.nameEn || prod.code
          : prod.nameAr || prod.code
        : row.productCode;
      const productSecondary = prod
        ? langEn
          ? prod.nameAr
          : prod.nameEn || row.productCode
        : row.productCode;
      const referenceLabel = inventoryMovementReferenceLabel(row, this.movementReferenceI18n());
      return {
        ...row,
        warehouseLabel,
        productLabel: productPrimary,
        productLabelSecondary: productSecondary,
        referenceLabel,
      };
    });
  });

  protected readonly totalCount = computed(() =>
    this.allWarehousesMode() ? this.serverTotalCount() : this.mergedRows().length,
  );

  protected readonly totalPages = computed(() => {
    if (this.allWarehousesMode()) {
      return this.serverTotalPages();
    }
    const n = this.mergedRows().length;
    return n > 0 ? Math.ceil(n / this.pageSize) : 0;
  });

  protected readonly pageSlice = computed(() => {
    const all = this.displayRows();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (this.allWarehousesMode()) {
      const total = this.serverTotalCount();
      if (total === 0) {
        return { from: 0, to: 0, idx, slice: [] as InventoryMovementDisplayRow[] };
      }
      const from = idx * ps + 1;
      const to = Math.min(total, from + all.length - 1);
      return { from, to, idx, slice: all };
    }
    const total = all.length;
    if (total === 0) {
      return { from: 0, to: 0, idx, slice: [] as InventoryMovementDisplayRow[] };
    }
    const start = idx * ps;
    const slice = all.slice(start, start + ps);
    return {
      from: start + 1,
      to: Math.min(total, start + slice.length),
      idx,
      slice,
    };
  });

  protected readonly kpiIncoming = computed(() =>
    this.mergedRows().reduce((sum, r) => sum + (r.qty > 0 ? r.qty : 0), 0),
  );

  protected readonly kpiOutgoing = computed(() =>
    this.mergedRows().reduce((sum, r) => sum + (r.qty < 0 ? Math.abs(r.qty) : 0), 0),
  );

  protected readonly kpiNet = computed(() => this.kpiIncoming() - this.kpiOutgoing());

  protected readonly turnoverPercent = computed(() => {
    const inQty = this.kpiIncoming();
    if (inQty <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((this.kpiOutgoing() / inQty) * 1000) / 10);
  });

  protected readonly chartBuckets = computed((): ChartDayBucket[] => {
    const map = new Map<string, { incoming: number; outgoing: number }>();
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    for (const row of this.mergedRows()) {
      const d = new Date(row.movementDate);
      if (Number.isNaN(d.getTime())) {
        continue;
      }
      const key = d.toISOString().slice(0, 10);
      const bucket = map.get(key) ?? { incoming: 0, outgoing: 0 };
      if (row.qty > 0) {
        bucket.incoming += row.qty;
      } else if (row.qty < 0) {
        bucket.outgoing += Math.abs(row.qty);
      }
      map.set(key, bucket);
    }
    const keys = [...map.keys()].sort().slice(-14);
    return keys.map((key) => {
      const b = map.get(key)!;
      const d = new Date(`${key}T00:00:00`);
      return {
        label: d.toLocaleDateString(locale, { month: 'short', day: 'numeric' }),
        incoming: b.incoming,
        outgoing: b.outgoing,
      };
    });
  });

  protected readonly chartMax = computed(() => {
    let max = 0;
    for (const b of this.chartBuckets()) {
      max = Math.max(max, b.incoming, b.outgoing);
    }
    return max > 0 ? max : 1;
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryMovementManagement.noPermission'), 'inventory-movement-management-perm-0');
      }
    });

    super();
    this.loadRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          const wh = this.appliedWarehouseId().trim();
          const allWarehouses = !wh && this.hasViewAllWarehousesPermission();
          if (!wh && !allWarehouses) {
            this.mergedRows.set([]);
            this.warnManyProducts.set(false);
            this.productCountLoaded.set(0);
            this.serverTotalCount.set(0);
            this.serverTotalPages.set(0);
            return EMPTY;
          }
          this.loading.set(true);
          if (allWarehouses) {
            return this.movementsApi
              .listPaged({
                pageNumber: this.pageIndex() + 1,
                pageSize: this.pageSize,
                productPublicId: this.appliedProductId() || null,
                fromUtc: this.toUtcStart(this.appliedFromDate()),
                toUtc: this.toUtcEnd(this.appliedToDate()),
                descending: true,
              })
              .pipe(
                map(
                  (page): LoadMovementsPageResult => ({
                    items: page.items ?? [],
                    productCount: 0,
                    tooManyProducts: false,
                    serverPaged: true,
                    totalCount: page.totalCount ?? 0,
                    totalPages: page.totalPages ?? 0,
                  }),
                ),
                finalize(() => this.loading.set(false)),
              );
          }
          return this.aggregator
            .loadMovements({
              warehousePublicId: wh,
              productPublicId: this.appliedProductId() || null,
              fromUtc: this.toUtcStart(this.appliedFromDate()),
              toUtc: this.toUtcEnd(this.appliedToDate()),
            })
            .pipe(
              map(
                (result): LoadMovementsPageResult => ({
                  ...result,
                  serverPaged: false,
                }),
              ),
              finalize(() => this.loading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result: LoadMovementsPageResult) => {
          this.mergedRows.set(result.items);
          this.productCountLoaded.set(result.productCount);
          this.warnManyProducts.set(result.tooManyProducts);
          if (result.serverPaged) {
            this.serverTotalCount.set(result.totalCount ?? 0);
            this.serverTotalPages.set(result.totalPages ?? 0);
          } else {
            this.serverTotalCount.set(0);
            this.serverTotalPages.set(0);
            this.pageIndex.set(0);
          }
        },
        error: (err: unknown) => {
          this.mergedRows.set([]);
          this.error.set(this.resolveError(err));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasInventoryMovementViewPermission(this.auth);
  }

  protected hasViewAllWarehousesPermission(): boolean {
    return authHasInventoryMovementViewAllWarehousesPermission(this.auth);
  }

  protected movementTypeLabel(type: number): string {
    return this.i18n.translate(movementTypeI18nKey(type as never));
  }

  private movementReferenceI18n() {
    return buildInventoryMovementReferenceI18n((key) => this.i18n.translate(key));
  }

  protected referenceRoute(row: InventoryMovementDisplayRow): string[] | null {
    return inventoryMovementReferenceLink(
      row.referenceEntityType,
      row.referenceDocumentNo,
      row.referencePublicId,
    ).route;
  }

  protected badgeTone(type: number): string {
    return movementBadgeTone(type as never);
  }

  protected onDraftWarehouseChange(value: string): void {
    this.draftWarehouseId.set(value);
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
    if (!this.draftWarehouseId().trim() && !this.hasViewAllWarehousesPermission()) {
      this.error.set(this.i18n.translate('inventoryMovementManagement.errorWarehouseRequired'));
      return;
    }
    this.appliedWarehouseId.set(this.draftWarehouseId());
    this.appliedProductId.set(this.draftProductId());
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    const next = Math.max(0, Math.min(max, p));
    this.pageIndex.set(next);
    if (this.allWarehousesMode()) {
      this.requestLoad();
    }
  }

  protected printTable(): void {
    if (this.displayRows().length === 0) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (this.displayRows().length === 0) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (this.displayRows().length === 0) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (this.displayRows().length === 0) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const rows = this.displayRows();
    const headers = [
      this.i18n.translate('inventoryMovementManagement.colDate'),
      this.i18n.translate('inventoryMovementManagement.colType'),
      this.i18n.translate('inventoryMovementManagement.colReference'),
      this.i18n.translate('inventoryMovementManagement.colWarehouse'),
      this.i18n.translate('inventoryMovementManagement.colProduct'),
      this.i18n.translate('inventoryMovementManagement.colQty'),
      this.colCostHeader(),
    ];
    return mapListRowsToDocument({
      title: this.i18n.translate('inventoryMovementManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: rows.map((r) => ({
        cells: [
          this.formatDate(r.movementDate),
          this.movementTypeLabel(r.movementType),
          r.referenceLabel,
          r.warehouseLabel,
          r.productLabel,
          String(r.qty),
          this.formatMoney(r.unitCost),
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  protected productOptionLabel(p: ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${name} (${p.code})` : name;
  }

  protected warehouseOptionLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected formatQty(qty: number): string {
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    const prefix = qty > 0 ? '+' : '';
    return prefix + qty.toLocaleString(locale, { maximumFractionDigits: 2 });
  }

  protected colCostHeader(): string {
    return this.i18n.translate('inventoryMovementManagement.colCost', {
      currency: this.currencyFormat.currencySuffix(),
    });
  }

  protected formatMoney(amount: number): string {
    return this.currencyFormat.formatAmount(amount);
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

  protected rowTrackKey(row: InventoryMovementDisplayRow): string {
    return row.publicId;
  }

  protected chartBarHeight(value: number): string {
    const max = this.chartMax();
    return `${Math.max(4, Math.round((value / max) * 100))}%`;
  }

  protected readonly maxProductsWarn = MOVEMENTS_MAX_PRODUCTS_WARN;

  private ensureUserThenLoad(): void {
    this.reportCurrency
      .ensureContext()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });

    const qp = this.route.snapshot.queryParamMap;
    const whQ = qp.get('warehousePublicId')?.trim() ?? '';
    const prodQ = qp.get('productPublicId')?.trim() ?? '';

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
            if (whQ) {
              this.draftWarehouseId.set(whQ);
              this.appliedWarehouseId.set(whQ);
            }
            if (prodQ) {
              this.draftProductId.set(prodQ);
              this.appliedProductId.set(prodQ);
              const prod = products.find((p) => normalizeGuidString(p.publicId) === normalizeGuidString(prodQ));
              if (prod) {
                this.draftProductSearch.set(this.productOptionLabel(prod));
              }
            }
            if (whQ && this.hasViewPermission()) {
              this.requestLoad();
            }
          },
        });
    };

    loadLookups();
    const u = this.auth.user();
    if (!u?.permissions?.length) {
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    }
  }

  private requestLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loadRequest.next();
  }

  private toUtcStart(dateStr: string): string | null {
    const d = dateStr?.trim();
    if (!d) {
      return null;
    }
    return new Date(`${d}T00:00:00`).toISOString();
  }

  private toUtcEnd(dateStr: string): string | null {
    const d = dateStr?.trim();
    if (!d) {
      return null;
    }
    return new Date(`${d}T23:59:59.999`).toISOString();
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('inventoryMovementManagement.errorForbidden');
      }
      return this.i18n.translate('login.errors.network');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
