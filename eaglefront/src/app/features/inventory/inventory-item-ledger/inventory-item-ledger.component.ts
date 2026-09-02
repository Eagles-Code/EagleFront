import { FormsModule } from '@angular/forms';
import { I18nService } from '../../../core/i18n/i18n.service';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, debounceTime, finalize, map, switchMap } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { InventoryBalanceListItemDto } from '../../../core/inventory/inventory-balance.model';
import { InventoryItemLedgerService } from '../../../core/inventory/inventory-item-ledger.service';
import type { InventoryLedgerRow } from '../../../core/inventory/inventory-movement.model';
import { authHasInventoryMovementViewPermission, authHasInventoryMovementViewAllWarehousesPermission } from '../../../core/inventory/inventory-movement-permissions';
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
import type { ProductLookupItem, ProductWarehouseLinkDto } from '../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import {
  type OpeningBalanceProductOption,
  filterOpeningBalanceProducts,
  toOpeningBalanceProductOption,
} from '../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { ReportCurrencyService } from '../../accounting-reports/report-currency.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import { normalizeFilterDateRange } from '../../../core/ui/management-summary.util';

const PRODUCT_SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-inventory-item-ledger',
  imports: [
    FormsModule,
    TranslatePipe, RouterLink, PrintExportToolbarComponent,
    AppPaginationNavComponent,
    AppDateInputComponent,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './inventory-item-ledger.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './inventory-item-ledger.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryItemLedgerComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly ledgerApi = inject(InventoryItemLedgerService);
  private readonly productsApi = inject(ProductsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'inventory.balance';

  protected override get reportFileName(): string {
    return 'inventory-item-ledger';
  }

  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly loadRequest = new Subject<void>();
  private readonly productSearchRequest = new Subject<string>();

  protected readonly pageSize = 15;
  protected readonly pageIndex = signal(0);

  protected readonly draftProductId = signal('');
  protected readonly draftProductSearch = signal('');
  protected readonly draftWarehouseId = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly productPickerOpen = signal(false);

  protected readonly appliedProductId = signal('');
  protected readonly appliedWarehouseId = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly loading = signal(false);
  protected readonly hasLoaded = signal(false);

  protected readonly balance = signal<InventoryBalanceListItemDto | null>(null);
  protected readonly ledgerRows = signal<InventoryLedgerRow[]>([]);
  protected readonly totals = signal({
    opening: 0,
    totalIncoming: 0,
    totalOutgoing: 0,
    closing: 0,
  });
  protected readonly postedOpeningBalanceQty = signal(0);
  protected readonly allWarehousesMode = signal(false);

  /** Opening balance shown in the item card: posted OB qty or period opening when filtered. */
  protected readonly cardOpeningBalance = computed(() => {
    if (this.appliedFromDate().trim()) {
      return this.totals().opening;
    }
    const posted = this.postedOpeningBalanceQty();
    if (posted !== 0) {
      return posted;
    }
    return this.totals().opening;
  });

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly productWarehouses = signal<ProductWarehouseLinkDto[]>([]);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productCatalogLoading = signal(false);

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.draftProductSearch().trim();
    const local = filterOpeningBalanceProducts(this.productOptions(), q, 15);
    if (!q) {
      return local;
    }
    const seen = new Set(local.map((p) => p.publicId));
    const merged = [...local];
    for (const row of this.apiProductHints()) {
      if (!seen.has(row.publicId)) {
        seen.add(row.publicId);
        merged.push(row);
      }
    }
    return merged.slice(0, 15);
  });

  protected readonly warehouseOptions = computed(() => {
    const links = this.productWarehouses();
    const all = this.warehouses();
    if (!this.draftProductId().trim() || links.length === 0) {
      return all;
    }
    const linkedIds = new Set(links.map((l) => normalizeGuidString(l.warehousePublicId)));
    const filtered = all.filter((w) => linkedIds.has(normalizeGuidString(w.publicId)));
    return filtered.length > 0 ? filtered : all;
  });

  protected readonly selectedProduct = computed(() => {
    const id = this.appliedProductId().trim();
    if (!id) {
      return null;
    }
    const fromCatalog =
      this.productOptions().find((p) => normalizeGuidString(p.publicId) === normalizeGuidString(id)) ??
      this.apiProductHints().find((p) => normalizeGuidString(p.publicId) === normalizeGuidString(id));
    if (fromCatalog) {
      return fromCatalog;
    }

    const balance = this.balance();
    if (balance && normalizeGuidString(balance.productPublicId) === normalizeGuidString(id)) {
      return this.ledgerProductOption({
        publicId: balance.productPublicId,
        code: balance.productCode,
        nameAr: balance.productNameEn,
        nameEn: balance.productNameEn,
      });
    }

    const movement = this.ledgerRows()[0];
    if (movement && normalizeGuidString(movement.productPublicId) === normalizeGuidString(id)) {
      return this.ledgerProductOption({
        publicId: movement.productPublicId,
        code: movement.productCode,
        nameAr: movement.productNameAr,
        nameEn: movement.productNameEn,
      });
    }

    return null;
  });

  protected readonly showLedgerSummary = computed(
    () =>
      this.hasLoaded() &&
      Boolean(this.appliedProductId().trim()) &&
      (Boolean(this.appliedWarehouseId().trim()) || this.allWarehousesMode()),
  );

  protected readonly selectedWarehouse = computed(() => {
    const id = this.appliedWarehouseId().trim();
    if (!id) {
      return null;
    }
    return (
      this.warehouseOptions().find((w) => normalizeGuidString(w.publicId) === normalizeGuidString(id)) ?? null
    );
  });

  protected readonly totalCount = computed(() => this.ledgerRows().length);

  protected readonly totalPages = computed(() => {
    const n = this.totalCount();
    return n > 0 ? Math.ceil(n / this.pageSize) : 0;
  });

  protected readonly pageSlice = computed(() => {
    const all = this.ledgerRows();
    const idx = this.pageIndex();
    const start = idx * this.pageSize;
    const slice = all.slice(start, start + this.pageSize);
    return {
      from: all.length === 0 ? 0 : start + 1,
      to: Math.min(all.length, start + slice.length),
      idx,
      slice,
    };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryItemLedger.noPermission'), 'inventory-item-ledger-perm-0');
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
          const prod = this.appliedProductId().trim();
          const allWarehouses = !wh && this.hasViewAllWarehousesPermission();
          if (!prod || (!wh && !allWarehouses)) {
            this.ledgerRows.set([]);
            this.balance.set(null);
            this.allWarehousesMode.set(false);
            return EMPTY;
          }
          this.loading.set(true);
          return this.ledgerApi
            .load({
              warehousePublicId: wh || null,
              productPublicId: prod,
              fromUtc: this.toUtcStart(this.appliedFromDate()),
              toUtc: this.toUtcEnd(this.appliedToDate()),
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.balance.set(result.balance);
          this.ledgerRows.set(result.rows);
          this.totals.set(result.totals);
          this.postedOpeningBalanceQty.set(result.postedOpeningBalanceQty);
          this.allWarehousesMode.set(result.allWarehouses);
          this.hasLoaded.set(true);
          this.pageIndex.set(0);
        },
        error: (err: unknown) => {
          this.ledgerRows.set([]);
          this.balance.set(null);
          this.postedOpeningBalanceQty.set(0);
          this.allWarehousesMode.set(false);
          this.error.set(this.resolveError(err));
        },
      });

    this.productSearchRequest
      .pipe(
        debounceTime(PRODUCT_SEARCH_DEBOUNCE_MS),
        switchMap((term) => {
          const trimmed = term.trim();
          if (!trimmed) {
            return of([] as OpeningBalanceProductOption[]);
          }
          return this.productsApi
            .listPaged({ pageNumber: 1, pageSize: 25, search: trimmed, includeInactive: false })
            .pipe(
              map((page) => (page.items ?? []).map((row) => toOpeningBalanceProductOption(row))),
              catchError(() => of([] as OpeningBalanceProductOption[])),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.apiProductHints.set(items));

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.bootstrap();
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

  protected badgeTone(type: number): string {
    return movementBadgeTone(type as never);
  }

  protected referenceLabel(row: InventoryLedgerRow): string {
    return inventoryMovementReferenceLabel(row, this.movementReferenceI18n());
  }

  private movementReferenceI18n() {
    return buildInventoryMovementReferenceI18n((key) => this.i18n.translate(key));
  }

  protected referenceRoute(row: InventoryLedgerRow): string[] | null {
    return inventoryMovementReferenceLink(
      row.referenceEntityType,
      row.referenceDocumentNo,
      row.referencePublicId,
    ).route;
  }

  protected onDraftProductSearchInput(value: string): void {
    this.draftProductSearch.set(value);
    this.draftProductId.set('');
    this.productPickerOpen.set(true);
    this.productSearchRequest.next(value);
  }

  protected selectProduct(p: OpeningBalanceProductOption): void {
    this.draftProductId.set(p.publicId);
    this.draftProductSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.loadProductWarehouses(p.publicId);
  }

  protected clearProductFilter(): void {
    this.draftProductId.set('');
    this.draftProductSearch.set('');
    this.productWarehouses.set([]);
    this.productPickerOpen.set(false);
  }

  protected onDraftWarehouseChange(value: string): void {
    this.draftWarehouseId.set(value);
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
const prod = this.draftProductId().trim();
    const wh = this.draftWarehouseId().trim();
    if (!prod) {
      this.error.set(this.i18n.translate('inventoryItemLedger.errorProductRequired'));
      return;
    }
    if (!wh && !this.hasViewAllWarehousesPermission()) {
      this.error.set(this.i18n.translate('inventoryItemLedger.errorWarehouseRequired'));
      return;
    }
    this.appliedProductId.set(prod);
    this.appliedWarehouseId.set(wh);
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.requestLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
  }

  protected printTable(): void {
    if (this.ledgerRows().length === 0) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (this.ledgerRows().length === 0) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (this.ledgerRows().length === 0) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (this.ledgerRows().length === 0) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const rows = this.ledgerRows();
    const totals = this.totals();
    const headers = [
      this.i18n.translate('inventoryItemLedger.colDate'),
      this.i18n.translate('inventoryItemLedger.colType'),
      this.i18n.translate('inventoryItemLedger.colReference'),
      this.i18n.translate('inventoryItemLedger.colIncoming'),
      this.i18n.translate('inventoryItemLedger.colOutgoing'),
      this.i18n.translate('inventoryItemLedger.colBalance'),
    ];
    const filters: { label: string; value: string }[] = [];
    const product = this.selectedProduct();
    if (product) {
      filters.push({
        label: this.i18n.translate('inventoryItemLedger.filterProductLabel'),
        value: this.productOptionLabel(product),
      });
    }
    const warehouse = this.selectedWarehouse();
    if (warehouse) {
      filters.push({
        label: this.i18n.translate('inventoryItemLedger.filterWarehouseLabel'),
        value: this.warehouseOptionLabel(warehouse),
      });
    } else if (this.allWarehousesMode()) {
      filters.push({
        label: this.i18n.translate('inventoryItemLedger.filterWarehouseLabel'),
        value: this.i18n.translate('inventoryItemLedger.allWarehousesLabel'),
      });
    }
    if (this.appliedFromDate()) {
      filters.push({
        label: this.i18n.translate('inventoryItemLedger.filterFromLabel'),
        value: this.appliedFromDate(),
      });
    }
    if (this.appliedToDate()) {
      filters.push({
        label: this.i18n.translate('inventoryItemLedger.filterToLabel'),
        value: this.appliedToDate(),
      });
    }

    const dataRows = [
      {
        cells: [
          '',
          this.i18n.translate('inventoryItemLedger.openingBalanceRow'),
          '',
          '',
          '',
          this.formatQty(totals.opening),
        ],
      },
      ...rows.map((r) => ({
        cells: [
          this.formatDate(r.movementDate),
          this.movementTypeLabel(r.movementType),
          this.referenceLabel(r),
          r.incomingQty ? this.formatQty(r.incomingQty) : '',
          r.outgoingQty ? this.formatQty(r.outgoingQty) : '',
          this.formatQty(r.runningBalance),
        ],
      })),
    ];

    return mapListRowsToDocument({
      title: this.i18n.translate('inventoryItemLedger.pageTitle'),
      filters,
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: dataRows,
      footerRow: {
        cells: [
          '',
          this.i18n.translate('inventoryItemLedger.tableTotalsLabel'),
          '',
          this.formatQty(totals.totalIncoming),
          this.formatQty(totals.totalOutgoing),
          this.formatQty(totals.closing),
        ],
      },
      totals: [
        { label: this.i18n.translate('inventoryItemLedger.statOpening'), value: this.formatQty(totals.opening) },
        {
          label: this.i18n.translate('inventoryItemLedger.statIncoming'),
          value: this.formatQty(totals.totalIncoming),
        },
        {
          label: this.i18n.translate('inventoryItemLedger.statOutgoing'),
          value: this.formatQty(totals.totalOutgoing),
        },
        {
          label: this.i18n.translate('inventoryItemLedger.statClosing'),
          value: this.formatQty(totals.closing),
          emphasize: true,
        },
      ],
      locale: this.i18n.lang(),
    });
  }

  protected productOptionLabel(p: OpeningBalanceProductOption | ProductLookupItem): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${name} (${p.code})` : name;
  }

  protected warehouseOptionLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected formatQty(qty: number): string {
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return qty.toLocaleString(locale, { maximumFractionDigits: 4 });
  }

  protected formatMoney(amount: number): string {
    return this.reportCurrency.formatAmount(amount, this.i18n.lang());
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

  protected warehouseRowLabel(row: InventoryLedgerRow): string {
    const wh = this.warehouses().find(
      (w) => normalizeGuidString(w.publicId) === normalizeGuidString(row.warehousePublicId),
    );
    if (wh) {
      return this.warehouseOptionLabel(wh);
    }
    return row.warehouseCode || '—';
  }

  protected rowTrackKey(row: InventoryLedgerRow): string {
    if (row.isWarehouseSectionHeader) {
      return `wh-${row.warehousePublicId}-${row.warehouseSectionLabel ?? ''}`;
    }
    return row.publicId;
  }

  private bootstrap(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    forkJoin({
      warehouses: this.warehousesApi.lookup({ includeInactive: false }),
      products: this.productsApi
        .listPaged({ pageNumber: 1, pageSize: 200, includeInactive: false })
        .pipe(map((page) => (page.items ?? []).map((row) => toOpeningBalanceProductOption(row)))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ warehouses, products }) => {
          this.warehouses.set(warehouses);
          this.productOptions.set(products);
          this.applyRouteQueryParams();
        },
        error: () => {
          this.warehouses.set([]);
          this.productOptions.set([]);
        },
      });
  }

  private applyRouteQueryParams(): void {
    const qp = this.route.snapshot.queryParamMap;
    const prod = qp.get('productPublicId')?.trim() ?? '';
    const wh = qp.get('warehousePublicId')?.trim() ?? '';
    const from = qp.get('from')?.trim() ?? '';
    const to = qp.get('to')?.trim() ?? '';
    if (prod) {
      this.draftProductId.set(prod);
      this.appliedProductId.set(prod);
      const found =
        this.productOptions().find((p) => normalizeGuidString(p.publicId) === normalizeGuidString(prod)) ??
        null;
      if (found) {
        this.draftProductSearch.set(this.productOptionLabel(found));
      }
      this.loadProductWarehouses(prod);
    }
    if (wh) {
      this.draftWarehouseId.set(wh);
      this.appliedWarehouseId.set(wh);
    }
    if (from) {
      this.draftFromDate.set(from);
      this.appliedFromDate.set(from);
    }
    if (to) {
      this.draftToDate.set(to);
      this.appliedToDate.set(to);
    }
    if (prod && (wh || this.hasViewAllWarehousesPermission())) {
      this.requestLoad();
    }
  }

  private loadProductWarehouses(productPublicId: string): void {
    const pid = productPublicId.trim();
    if (!pid) {
      this.productWarehouses.set([]);
      return;
    }
    this.productsApi
      .listWarehouses(pid)
      .pipe(
        catchError(() => of([] as ProductWarehouseLinkDto[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((links) => this.productWarehouses.set(links));
  }

  private requestLoad(): void {
    this.loadRequest.next();
  }

  private toUtcStart(dateOnly: string): string | null {
    const d = dateOnly.trim();
    if (!d) {
      return null;
    }
    return new Date(`${d}T00:00:00.000Z`).toISOString();
  }

  private toUtcEnd(dateOnly: string): string | null {
    const d = dateOnly.trim();
    if (!d) {
      return null;
    }
    return new Date(`${d}T23:59:59.999Z`).toISOString();
  }

  private ledgerProductOption(options: {
    publicId: string;
    code: string;
    nameAr: string;
    nameEn: string;
  }): OpeningBalanceProductOption {
    return {
      publicId: options.publicId,
      code: options.code,
      nameAr: options.nameAr,
      nameEn: options.nameEn,
      sku: null,
      barcode: null,
      isActive: true,
    };
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return this.i18n.translate('inventoryItemLedger.errorForbidden');
      }
    }
    return this.i18n.translate('inventoryItemLedger.errorLoad');
  }
}
