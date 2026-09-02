import { createToastSuccessSignal, createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators, type AbstractControl } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  EMPTY,
  Observable,
  Subject,
  forkJoin,
  merge,
  of,
  switchMap,
  from,
  concatMap,
  toArray,
  throwError,
} from 'rxjs';
import {catchError, debounceTime, finalize, map, skip, startWith } from 'rxjs/operators';
import { InventorySerialStatus } from '../../../../core/inventory/inventory-serial.model';
import { SerialLookupService } from '../../../../core/inventory/serial-lookup.service';
import {
  filterOpeningBalanceProducts,
  findExactOpeningBalanceProduct,
  mergeLookupWithListBarcodes,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../../core/products/product-opening-catalog.util';
import { AuthService } from '../../../../core/auth/auth.service';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { resolveInventoryTransferError } from '../inventory-transfer-error.util';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { InventoryBatchListItemDto } from '../../../../core/inventory/inventory-batch.model';
import { InventoryBatchesService } from '../../../../core/inventory/inventory-batches.service';
import type { InventoryBalanceListItemDto } from '../../../../core/inventory/inventory-balance.model';
import { InventoryBalancesService } from '../../../../core/inventory/inventory-balances.service';
import {
  InventoryTransferFulfillmentStatus,
  type InventoryTransferDetailDto,
  type InventoryTransferLineDto,
} from '../../../../core/inventory/inventory-transfer.model';
import {
  authHasInventoryTransferCreatePermission,
  authHasInventoryTransferEditPermission,
} from '../../../../core/inventory/inventory-transfer-permissions';
import { InventoryTransfersService } from '../../../../core/inventory/inventory-transfers.service';
import {
  StockRequestStatus,
  type StockRequestDetailDto,
  type StockRequestListItemDto,
} from '../../../../core/inventory/stock-request.model';
import { StockRequestsService } from '../../../../core/inventory/stock-requests.service';
import {
  mergeTransferLinesWithSerialCache,
  writeTransferLineSerialCache,
} from '../../../../core/inventory/inventory-transfer-serial-cache.util';
import type { ProductDetailDto, ProductListItemDto } from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { ProductsService } from '../../../../core/products/products.service';
import { UnitsService } from '../../../../core/units/units.service';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { CurrencyFormatService } from '../../../../core/currency/currency-format.service';
import { AppDateInputComponent } from '../../../../core/forms';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { AppFilterAutocompleteOpenDirective } from '../../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import { SerialVerifyPanelComponent } from '../../../../shared/serial-verify-panel/serial-verify-panel.component';

const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const SERIAL_LOOKUP_DEBOUNCE_MS = 350;
const STOCK_REQUEST_SEARCH_DEBOUNCE_MS = 300;
const PRODUCT_CATALOG_PAGE_SIZE = 200;
const SERIAL_PRODUCT_QTY = 1;
const LOCAL_LINE_PREFIX = 'local-';

function newLocalLineId(): string {
  return `${LOCAL_LINE_PREFIX}${crypto.randomUUID()}`;
}

interface SelectedStockRequestLink {
  publicId: string;
  code: string;
  linkable: boolean;
}

function isLocalLineId(publicId: string): boolean {
  return publicId.startsWith(LOCAL_LINE_PREFIX);
}

@Component({
  selector: 'app-add-edit-inventory-transfer',
  imports: [TranslatePipe, ReactiveFormsModule, RouterLink, DecimalPipe, FormFieldFooterComponent, SerialVerifyPanelComponent,
    AppDateInputComponent,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './add-edit-inventory-transfer.component.html',
  styleUrl: './add-edit-inventory-transfer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditInventoryTransferComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  @ViewChild('productSearchInput') private productSearchInput?: ElementRef<HTMLInputElement>;

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  protected readonly currencySuffix = computed(() => this.currencyFormat.currencySuffix());
  private readonly auth = inject(AuthService);
  private readonly transfersApi = inject(InventoryTransfersService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly balancesApi = inject(InventoryBalancesService);
  private readonly batchesApi = inject(InventoryBatchesService);
  private readonly serialLookup = inject(SerialLookupService);
  private readonly stockRequestsApi = inject(StockRequestsService);

  private readonly productSearchRequest = new Subject<string>();
  private readonly stockRequestSearchRequest = new Subject<string>();
  private readonly serialLookupRequest = new Subject<void>();

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly posting = signal(false);
  protected readonly addingLine = signal(false);
  protected readonly isCreate = signal(true);
  protected readonly transferPublicId = signal<string | null>(null);
  protected readonly referenceCode = signal('');
  protected readonly lines = signal<InventoryTransferLineDto[]>([]);

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly balances = signal<InventoryBalanceListItemDto[]>([]);
  protected readonly productSearch = signal('');
  protected readonly productId = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productCatalogLoading = signal(false);
  protected readonly selectedProductDetail = signal<ProductDetailDto | null>(null);
  protected readonly draftBatches = signal<InventoryBatchListItemDto[]>([]);
  protected readonly batchesLoading = signal(false);
  protected readonly draftSerialNo = signal('');
  protected readonly serialLookupKey = signal<string | null>(null);
  protected readonly serialLookupParams = signal<Record<string, string>>({});
  protected readonly serialLookupVariant = signal<'info' | 'ok' | 'warn'>('info');
  protected readonly draftBatchPublicId = signal('');
  protected readonly draftUnitPublicId = signal('');
  protected readonly draftQty = signal('1');
  protected readonly lineSerialDrafts = signal<Record<string, string>>({});
  protected readonly productTrackingById = signal<
    Record<string, { hasSerial: boolean; hasBatch: boolean }>
  >({});
  protected readonly fromWarehouseId = signal('');
  protected readonly toWarehouseId = signal('');
  /** Server line ids last loaded or saved — used to detect removals on persist. */
  private readonly persistedLineIdsAtSave = signal<string[]>([]);
  private readonly isDirty = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly stockRequestSearch = signal('');
  protected readonly stockRequestPickerOpen = signal(false);
  protected readonly linkableStockRequests = signal<StockRequestListItemDto[]>([]);
  protected readonly searchedStockRequests = signal<StockRequestListItemDto[]>([]);
  protected readonly stockRequestSearchLoading = signal(false);
  protected readonly selectedStockRequest = signal<SelectedStockRequestLink | null>(null);

  protected readonly hasUnsavedChanges = computed(() => this.isDirty());

  protected readonly warehouseFieldErrorKeys: Record<string, string> = {
    required: 'inventoryTransferForm.validationWarehouseRequired',
    sameWarehouse: 'inventoryTransferForm.sameWarehouse',
  };

  protected readonly lineDraftProductErrorKeys: Record<string, string> = {
    required: 'inventoryTransferForm.errorProductRequired',
    notFound: 'inventoryTransferForm.productSearchEmpty',
  };

  protected readonly lineDraftQtyErrorKeys: Record<string, string> = {
    min: 'inventoryTransferForm.invalidQty',
    required: 'inventoryTransferForm.invalidQty',
  };

  protected readonly lineDraftBatchErrorKeys: Record<string, string> = {
    required: 'inventoryTransferForm.errorBatchRequired',
  };

  protected readonly lineDraftSerialErrorKeys: Record<string, string> = {
    required: 'inventoryTransferForm.errorSerialRequired',
    serialDuplicate: 'inventoryTransferForm.errorSerialDuplicate',
    serialInvalid: 'inventoryTransferForm.errorSerialInvalid',
  };

  protected readonly lineDraftUnitErrorKeys: Record<string, string> = {
    required: 'inventoryTransferForm.validationUnitRequired',
  };

  protected readonly lineFieldErrors = signal<Record<string, string>>({});

  protected readonly transferDateErrorKeys: Record<string, string> = {
    required: 'inventoryTransferForm.validationTransferDateRequired',
  };

  protected readonly lineDraft = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
    unitPublicId: ['', Validators.required],
    qty: [1, [Validators.required, Validators.min(0.0001)]],
    serialNo: [''],
    batchPublicId: [''],
  });

  protected readonly form = this.fb.nonNullable.group({
    fromWarehousePublicId: ['', Validators.required],
    toWarehousePublicId: ['', Validators.required],
    transferDate: [this.todayIso(), Validators.required],
    transportResponsible: [''],
    notes: [''],
    expectedArrivalUtc: [''],
    shippingCostEstimate: [null as number | null],
    hasTransportInsurance: [false],
  });

  protected readonly transferDateValue = toSignal(
    this.form.controls.transferDate.valueChanges.pipe(startWith(this.form.controls.transferDate.value)),
    { initialValue: this.form.controls.transferDate.value },
  );

  protected readonly totalItems = computed(() => this.lines().length);
  protected readonly totalQty = computed(() => this.lines().reduce((s, l) => s + l.expectedQty, 0));

  /** Reactive form values are not signal-backed; sync via fromWarehouseId/toWarehouseId. */
  protected readonly warehousesPickState = computed(() => {
    const from = this.fromWarehouseId();
    const to = this.toWarehouseId();
    if (!from || !to) {
      return 'missing' as const;
    }
    if (from === to) {
      return 'same' as const;
    }
    return 'ready' as const;
  });

  protected readonly canPickProducts = computed(() => this.warehousesPickState() === 'ready');

  protected readonly requiresSerialTracking = computed(
    () => this.selectedProductDetail()?.hasSerial === true,
  );

  protected readonly requiresBatchTracking = computed(
    () => this.selectedProductDetail()?.hasBatch === true,
  );

  protected readonly filteredProductSuggestions = computed(() => {
    const q = this.productSearch().trim();
    if (!q) {
      return [];
    }
    const local = filterOpeningBalanceProducts(this.productOptions(), q, 15);
    const seen = new Set(local.map((p) => p.publicId));
    const merged = [...local];
    for (const row of this.apiProductHints()) {
      if (!seen.has(row.publicId)) {
        seen.add(row.publicId);
        merged.push(row);
      }
    }
    return merged.slice(0, 20);
  });

  protected readonly draftUnitLabel = computed(() => {
    const id = this.normalizeUnitId(this.draftUnitPublicId());
    const unit = this.units().find((u) => this.normalizeUnitId(u.publicId) === id);
    if (!unit) {
      return '—';
    }
    return this.i18n.lang() === 'en' ? unit.nameEn : unit.nameAr;
  });

  protected readonly productStatusMessage = computed(() => {
    const d = this.selectedProductDetail();
    if (!d) {
      return null;
    }
    if (this.requiresSerialTracking()) {
      return this.i18n.translate('inventoryTransferForm.productStatusSerial');
    }
    if (this.requiresBatchTracking()) {
      return this.i18n.translate('inventoryTransferForm.productStatusBatch');
    }
    return null;
  });

  protected readonly filteredStockRequestSuggestions = computed(() => {
    const q = this.stockRequestSearch().trim().toLowerCase();
    const pool = q.length >= 2 ? this.searchedStockRequests() : this.linkableStockRequests();
    if (!q) {
      return pool.slice(0, 20);
    }
    return pool
      .filter((r) => r.code.toLowerCase().includes(q))
      .slice(0, 20);
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryTransferForm.noPermission'), 'add-edit-inventory-transfer-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.transferPublicId.set(pid && !isNew ? pid : null);
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadLookups();

    this.productSearchRequest
      .pipe(
        debounceTime(PRODUCT_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.apiProductHints.set([]);
            return EMPTY;
          }
          this.productCatalogLoading.set(true);
          return this.productsApi
            .listPaged({
              pageNumber: 1,
              pageSize: 25,
              search: trimmed,
              includeInactive: false,
            })
            .pipe(
              map((page) => (page.items ?? []).map((row) => toOpeningBalanceProductOption(row))),
              catchError(() => of([] as OpeningBalanceProductOption[])),
              finalize(() => this.productCatalogLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.apiProductHints.set(items));

    this.serialLookupRequest
      .pipe(
        debounceTime(SERIAL_LOOKUP_DEBOUNCE_MS),
        switchMap(() => {
          this.serialLookupKey.set(null);
          this.serialLookupParams.set({});
          this.serialLookupVariant.set('info');
          const serialNo = this.draftSerialNo().trim();
          const productId = this.productId().trim();
          const wh = this.fromWarehouseId().trim();
          if (!serialNo || !productId || !wh || !this.requiresSerialTracking()) {
            return EMPTY;
          }
          return this.serialLookup
            .lookup(serialNo, {
              productPublicId: productId,
              warehousePublicId: wh,
              status: InventorySerialStatus.InStock,
            })
            .pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((lookup) => {
        if (!lookup) {
          return;
        }
        if (lookup.found && lookup.exactMatch?.status === InventorySerialStatus.InStock) {
          this.serialLookupKey.set('serialLookup.inSourceWarehouse');
          this.serialLookupParams.set({});
          this.serialLookupVariant.set('ok');
        } else {
          this.serialLookupKey.set('serialLookup.notInSourceWarehouse');
          this.serialLookupParams.set({});
          this.serialLookupVariant.set('warn');
        }
      });

    this.stockRequestSearchRequest
      .pipe(
        debounceTime(STOCK_REQUEST_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.searchedStockRequests.set([]);
            return EMPTY;
          }
          this.stockRequestSearchLoading.set(true);
          return this.stockRequestsApi
            .listPaged({ pageNumber: 1, pageSize: 25 })
            .pipe(
              map((page) =>
                (page.items ?? []).filter((r) => r.code.toLowerCase().includes(trimmed.toLowerCase())),
              ),
              catchError(() => of([] as StockRequestListItemDto[])),
              finalize(() => this.stockRequestSearchLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.searchedStockRequests.set(items));

    this.syncWarehouseSignals();

    merge(
      this.form.controls.fromWarehousePublicId.valueChanges,
      this.form.controls.toWarehousePublicId.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const wasReady = this.canPickProducts();
        this.syncWarehouseSignals();
        this.clearControlError(this.form.controls.toWarehousePublicId, 'sameWarehouse');
        if (!wasReady && this.canPickProducts()) {
          queueMicrotask(() => this.focusProductSearch());
        }
      });

    this.form.controls.fromWarehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((wh) => {
        if (wh) {
          this.loadBalances(wh);
        }
        const prod = this.lineDraft.controls.productPublicId.value;
        if (prod) {
          this.loadDraftBatches(prod);
        }
      });

    this.form.valueChanges
      .pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.markDirty());

    if (pid && !isNew) {
      this.loadTransfer(pid);
    } else {
      this.loadLinkableStockRequests();
      this.loading.set(false);
      const stockRequestId = this.route.snapshot.queryParamMap.get('stockRequestId')?.trim();
      if (stockRequestId) {
        this.applyStockRequestByPublicId(stockRequestId);
      }
    }
  }

  private markDirty(): void {
    this.isDirty.set(true);
  }

  protected lineFieldError(linePublicId: string): string | null {
    return this.lineFieldErrors()[linePublicId] ?? null;
  }

  private revealFieldErrors(): void {
    this.showFieldErrors.set(true);
  }

  private setControlError(control: AbstractControl, errorKey: string, merge = false): void {
    const next =
      merge && control.errors ? { ...control.errors, [errorKey]: true } : { [errorKey]: true };
    control.setErrors(next);
    control.markAsTouched();
    this.revealFieldErrors();
  }

  private clearControlError(control: AbstractControl, errorKey: string): void {
    const errors = control.errors;
    if (!errors?.[errorKey]) {
      return;
    }
    const { [errorKey]: _removed, ...rest } = errors;
    control.setErrors(Object.keys(rest).length > 0 ? rest : null);
  }

  private validateWarehousesForPick(): void {
    this.revealFieldErrors();
    this.form.markAllAsTouched();
    const state = this.warehousesPickState();
    if (state === 'same') {
      this.setControlError(this.form.controls.toWarehousePublicId, 'sameWarehouse', true);
    }
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasInventoryTransferCreatePermission(this.auth)
      : authHasInventoryTransferEditPermission(this.auth);
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected stockRequestOptionLabel(r: StockRequestListItemDto): string {
    return `#${r.code}`;
  }

  protected onStockRequestSearchInput(value: string): void {
    this.stockRequestSearch.set(value);
    this.stockRequestPickerOpen.set(true);
    this.stockRequestSearchRequest.next(value);
  }

  protected selectStockRequest(item: StockRequestListItemDto): void {
    this.stockRequestSearch.set(this.stockRequestOptionLabel(item));
    this.stockRequestPickerOpen.set(false);
    this.applyStockRequestByPublicId(item.publicId);
  }

  protected clearStockRequest(): void {
    this.selectedStockRequest.set(null);
    this.stockRequestSearch.set('');
    this.searchedStockRequests.set([]);
  }

  protected stockRequestPublicIdForLink(): string | null {
    const selected = this.selectedStockRequest();
    return selected?.linkable ? selected.publicId : null;
  }

  private loadLinkableStockRequests(): void {
    this.stockRequestsApi
      .listPaged({ pageNumber: 1, pageSize: 50, linkableOnly: true })
      .pipe(catchError(() => of({ items: [] as StockRequestListItemDto[] })), takeUntilDestroyed(this.destroyRef))
      .subscribe((page) => this.linkableStockRequests.set(page.items ?? []));
  }

  private applyStockRequestByPublicId(publicId: string): void {
    this.stockRequestsApi
      .getByPublicId(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.selectedStockRequest.set({
            publicId: detail.publicId,
            code: detail.code,
            linkable: this.isLinkableStockRequest(detail),
          });
          this.prefillFromStockRequest(detail);
        },
        error: () => this.error.set(this.i18n.translate('inventoryTransferForm.stockRequestEmpty')),
      });
  }

  private isLinkableStockRequest(detail: StockRequestDetailDto): boolean {
    if (detail.inventoryTransferPublicId) {
      return false;
    }
    return (
      detail.status === StockRequestStatus.Approved ||
      detail.status === StockRequestStatus.PartiallyApproved
    );
  }

  private prefillFromStockRequest(detail: StockRequestDetailDto): void {
    this.form.patchValue({
      fromWarehousePublicId: detail.supplyingWarehousePublicId,
      toWarehousePublicId: detail.requestingWarehousePublicId,
    });
    this.syncWarehouseSignals();
    if (detail.supplyingWarehousePublicId) {
      this.loadBalances(detail.supplyingWarehousePublicId);
    }
    this.markDirty();

    if (detail.lines.length === 0) {
      this.lines.set([]);
      this.success.set(this.i18n.translate('inventoryTransferForm.stockRequestPrefillHint'));
      return;
    }

    forkJoin(
      detail.lines.map((line) =>
        this.productsApi.getByPublicId(line.productPublicId).pipe(
          map((product) => this.buildLocalLinesFromStockRequest(line, product)),
          catchError(() => of([] as InventoryTransferLineDto[])),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((rowGroups) => {
        const rows = rowGroups.flat();
        this.lines.set(rows);
        this.enrichProductTracking(rows.map((r) => r.productPublicId));
        const hasSerialRows = rows.some((r) => this.productTrackingById()[r.productPublicId]?.hasSerial);
        this.success.set(
          this.i18n.translate(
            hasSerialRows
              ? 'inventoryTransferForm.stockRequestSerialExpandHint'
              : 'inventoryTransferForm.stockRequestPrefillHint',
          ),
        );
        this.markDirty();
      });
  }

  private buildLocalLinesFromStockRequest(
    line: StockRequestDetailDto['lines'][number],
    product: ProductDetailDto,
  ): InventoryTransferLineDto[] {
    const unitId = this.normalizeUnitId(product.baseUnitPublicId);
    const unit = this.units().find((u) => this.normalizeUnitId(u.publicId) === unitId);
    const qty = line.approvedQty > 0 ? line.approvedQty : line.requestedQty;
    const base = {
      productPublicId: product.publicId,
      productCode: product.code,
      productNameAr: product.nameAr,
      productNameEn: product.nameEn,
      productVariantPublicId: line.productVariantPublicId ?? null,
      productVariantCode: line.productVariantCode ?? null,
      unitPublicId: unitId,
      unitNameAr: unit?.nameAr ?? '',
      unitNameEn: unit?.nameEn ?? '',
      batchPublicId: null as string | null,
      batchNo: null as string | null,
      receivedQty: 0,
      lineNote: line.notes ?? null,
    };

    if (product.hasSerial) {
      const unitCount = Math.floor(qty);
      if (unitCount < 1) {
        return [];
      }
      this.productTrackingById.update((m) => ({
        ...m,
        [product.publicId]: { hasSerial: true, hasBatch: product.hasBatch },
      }));
      return Array.from({ length: unitCount }, () => ({
        publicId: newLocalLineId(),
        ...base,
        serialNo: null,
        expectedQty: SERIAL_PRODUCT_QTY,
        remainingQty: SERIAL_PRODUCT_QTY,
      }));
    }

    return [
      {
        publicId: newLocalLineId(),
        ...base,
        serialNo: null,
        expectedQty: qty,
        remainingQty: qty,
      },
    ];
  }

  protected productOptionLabel(p: OpeningBalanceProductOption): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected productSecondaryLine(p: OpeningBalanceProductOption): string | null {
    const parts: string[] = [];
    if (p.barcode?.trim()) {
      parts.push(p.barcode.trim());
    }
    if (p.sku?.trim() && p.sku.trim() !== p.barcode?.trim()) {
      parts.push(p.sku.trim());
    }
    if (p.code?.trim()) {
      parts.push(p.code.trim());
    }
    return parts.length > 0 ? parts.join(' · ') : null;
  }

  protected normalizeUnitId(id: string | null | undefined): string {
    return normalizeGuidString(id ?? '');
  }

  protected lineSerialDraft(line: InventoryTransferLineDto): string {
    const draft = this.lineSerialDrafts()[line.publicId];
    if (draft !== undefined) {
      return draft;
    }
    return line.serialNo ?? '';
  }

  protected lineIsSerialProduct(line: InventoryTransferLineDto): boolean {
    const meta = this.productTrackingById()[line.productPublicId];
    if (meta?.hasSerial === true) {
      return true;
    }
    return Boolean(line.serialNo?.trim());
  }

  protected lineProductName(line: InventoryTransferLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitLabel(line: InventoryTransferLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected availableBalance(line: InventoryTransferLineDto): number {
    const fromWh = this.form.controls.fromWarehousePublicId.value;
    const hit = this.balances().find(
      (b) =>
        b.warehousePublicId === fromWh &&
        b.productPublicId === line.productPublicId &&
        (b.productVariantPublicId ?? null) === (line.productVariantPublicId ?? null),
    );
    return hit?.onHandQty ?? 0;
  }

  protected cancel(): void {
    void this.router.navigate(['/app/inventory/transfers']);
  }

  protected focusProductSearch(): void {
    if (!this.canPickProducts()) {
      return;
    }
    queueMicrotask(() => this.productSearchInput?.nativeElement?.focus());
  }

  protected onProductSearchBlur(): void {
    queueMicrotask(() => this.productPickerOpen.set(false));
  }

  protected onProductSearchKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    this.tryResolveProductFromSearch();
  }

  protected onDraftSerialInput(value: string): void {
    this.draftSerialNo.set(value);
    this.lineDraft.patchValue({ serialNo: value }, { emitEvent: false });
    this.clearControlError(this.lineDraft.controls.serialNo, 'required');
    this.clearControlError(this.lineDraft.controls.serialNo, 'serialDuplicate');
    this.clearControlError(this.lineDraft.controls.serialNo, 'serialInvalid');
    this.serialLookupRequest.next();
  }

  protected onDraftBatchChange(value: string): void {
    this.draftBatchPublicId.set(value);
    this.lineDraft.patchValue({ batchPublicId: value }, { emitEvent: false });
    this.clearControlError(this.lineDraft.controls.batchPublicId, 'required');
  }

  protected onDraftUnitChange(value: string): void {
    const unitId = this.normalizeUnitId(value);
    this.draftUnitPublicId.set(unitId);
    this.lineDraft.patchValue({ unitPublicId: unitId }, { emitEvent: false });
    this.clearControlError(this.lineDraft.controls.unitPublicId, 'required');
  }

  protected onDraftQtyInput(value: string): void {
    this.draftQty.set(value);
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) {
      this.lineDraft.patchValue({ qty: n }, { emitEvent: false });
      this.clearControlError(this.lineDraft.controls.qty, 'min');
    }
  }

  protected onLineSerialInput(line: InventoryTransferLineDto, value: string): void {
    this.lineSerialDrafts.update((m) => ({ ...m, [line.publicId]: value }));
    this.lineFieldErrors.update((m) => {
      if (!m[line.publicId]) {
        return m;
      }
      const next = { ...m };
      delete next[line.publicId];
      return next;
    });
  }

  private syncWarehouseSignals(): void {
    this.fromWarehouseId.set(this.form.controls.fromWarehousePublicId.value);
    this.toWarehouseId.set(this.form.controls.toWarehousePublicId.value);
  }

  protected lineQtyEditable(line: InventoryTransferLineDto): boolean {
    return !this.lineIsSerialProduct(line);
  }

  protected lineUnitEditable(line: InventoryTransferLineDto): boolean {
    return !this.lineIsSerialProduct(line);
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productId.set('');
    this.lineDraft.patchValue({ productPublicId: '' });
    this.selectedProductDetail.set(null);
    this.draftBatches.set([]);
    this.draftSerialNo.set('');
    this.draftBatchPublicId.set('');
    this.draftUnitPublicId.set('');
    this.draftQty.set('1');
    this.lineDraft.patchValue({ unitPublicId: '', batchPublicId: '', serialNo: '', qty: 1 });
    this.clearControlError(this.lineDraft.controls.productPublicId, 'required');
    this.clearControlError(this.lineDraft.controls.productPublicId, 'notFound');
    this.productPickerOpen.set(value.trim().length > 0);
    if (!value.trim()) {
      this.apiProductHints.set([]);
    }
    this.productSearchRequest.next(value);
  }

  protected selectProduct(p: OpeningBalanceProductOption): void {
    this.productId.set(p.publicId);
    this.lineDraft.patchValue({ productPublicId: p.publicId });
    this.clearControlError(this.lineDraft.controls.productPublicId, 'required');
    this.clearControlError(this.lineDraft.controls.productPublicId, 'notFound');
    this.productSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.apiProductHints.set([]);
    this.loadProductDetail(p.publicId);
  }

  protected addLine(): void {
    if (!this.canPickProducts()) {
      this.validateWarehousesForPick();
      return;
    }

    this.addingLine.set(true);
    this.validateBeforeAddLine()
      .pipe(finalize(() => this.addingLine.set(false)))
      .subscribe({
        next: (ok) => {
          if (!ok) {
            return;
          }
          const detail = this.selectedProductDetail()!;
          const line = this.buildLocalLine(detail);
          if (line.serialNo?.trim()) {
            writeTransferLineSerialCache(this.transferPublicId() ?? 'draft-local', [
              ...this.lines(),
              line,
            ]);
          }
          this.lines.update((rows) => [...rows, line]);
          this.markDirty();
          this.productTrackingById.update((m) => ({
            ...m,
            [detail.publicId]: { hasSerial: detail.hasSerial, hasBatch: detail.hasBatch },
          }));
          this.resetLineDraft();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private validateBeforeAddLine(): Observable<boolean> {
    this.revealFieldErrors();
    this.lineDraft.markAllAsTouched();

    const detail = this.selectedProductDetail();
    if (!detail || !this.productId().trim()) {
      this.setControlError(this.lineDraft.controls.productPublicId, 'required');
      return of(false);
    }

    const unitId =
      this.normalizeUnitId(this.draftUnitPublicId()) ||
      this.normalizeUnitId(detail.baseUnitPublicId);
    if (!unitId) {
      this.setControlError(this.lineDraft.controls.unitPublicId, 'required');
      return of(false);
    }
    this.draftUnitPublicId.set(unitId);
    this.lineDraft.patchValue({ unitPublicId: unitId });

    if (detail.hasBatch) {
      const batchId = this.draftBatchPublicId().trim();
      if (!batchId) {
        this.setControlError(this.lineDraft.controls.batchPublicId, 'required');
        return of(false);
      }
      this.lineDraft.patchValue({ batchPublicId: batchId });
    }

    if (detail.hasSerial) {
      const serial = this.draftSerialNo().trim() || this.lineDraft.controls.serialNo.value.trim();
      if (!serial) {
        this.setControlError(this.lineDraft.controls.serialNo, 'required');
        return of(false);
      }
      const duplicate = this.lines().some(
        (l) => (l.serialNo ?? '').trim().toLowerCase() === serial.toLowerCase(),
      );
      if (duplicate) {
        this.setControlError(this.lineDraft.controls.serialNo, 'serialDuplicate');
        return of(false);
      }
      return this.verifySerialInSourceWarehouse(serial, detail.publicId).pipe(
        map((ok) => {
          if (!ok) {
            this.setControlError(this.lineDraft.controls.serialNo, 'serialInvalid');
          }
          return ok;
        }),
      );
    }

    const qty = Number(this.draftQty());
    if (!Number.isFinite(qty) || qty <= 0) {
      this.setControlError(this.lineDraft.controls.qty, 'min');
      return of(false);
    }
    this.lineDraft.patchValue({ qty });
    return of(true);
  }

  private verifySerialInSourceWarehouse(serialNo: string, productPublicId: string): Observable<boolean> {
    const wh = this.fromWarehouseId();
    const sn = serialNo.trim();
    if (!wh || !sn) {
      return of(false);
    }
    return this.serialLookup
      .lookup(sn, {
        warehousePublicId: wh,
        productPublicId,
        status: InventorySerialStatus.InStock,
      })
      .pipe(
        map((result) => result.found && result.exactMatch?.status === InventorySerialStatus.InStock),
        catchError(() => of(false)),
      );
  }

  private tryResolveProductFromSearch(): void {
    const q = this.productSearch().trim();
    if (!q) {
      return;
    }
    const exact = findExactOpeningBalanceProduct(this.productOptions(), q);
    if (exact) {
      this.selectProduct(exact);
      return;
    }
    const filtered = filterOpeningBalanceProducts(this.productOptions(), q, 5);
    if (filtered.length === 1) {
      this.selectProduct(filtered[0]!);
      return;
    }
    const apiMatch = findExactOpeningBalanceProduct(this.apiProductHints(), q);
    if (apiMatch) {
      this.selectProduct(apiMatch);
      return;
    }
    if (filtered.length === 0 && this.apiProductHints().length === 1) {
      this.selectProduct(this.apiProductHints()[0]!);
      return;
    }
    this.setControlError(this.lineDraft.controls.productPublicId, 'notFound');
    this.productPickerOpen.set(true);
  }

  protected onLineSerialBlur(line: InventoryTransferLineDto, value: string): void {
    const trimmed = value.trim();
    this.lineSerialDrafts.update((m) => {
      const next = { ...m };
      delete next[line.publicId];
      return next;
    });
    if ((line.serialNo ?? '') === trimmed) {
      return;
    }
    const applyLocal = () => {
      this.updateLocalLine(line.publicId, {
        serialNo: trimmed || null,
        expectedQty: this.lineIsSerialProduct(line) ? SERIAL_PRODUCT_QTY : line.expectedQty,
      });
    };
    if (trimmed && !line.batchNo) {
      this.verifySerialInSourceWarehouse(trimmed, line.productPublicId).subscribe((ok) => {
        if (!ok) {
          this.lineFieldErrors.update((m) => ({
            ...m,
            [line.publicId]: 'inventoryTransferForm.errorSerialInvalid',
          }));
          this.lineSerialDrafts.update((m) => ({ ...m, [line.publicId]: line.serialNo ?? '' }));
          return;
        }
        applyLocal();
      });
      return;
    }
    applyLocal();
  }

  protected onLineQtyBlur(line: InventoryTransferLineDto, raw: string): void {
    if (this.lineIsSerialProduct(line)) {
      return;
    }
    const qty = Number(raw);
    if (!Number.isFinite(qty) || qty <= 0) {
      return;
    }
    if (qty === line.expectedQty) {
      return;
    }
    this.updateLocalLine(line.publicId, { expectedQty: qty, remainingQty: qty });
  }

  protected onLineUnitChange(line: InventoryTransferLineDto, unitPublicId: string): void {
    if (this.lineIsSerialProduct(line)) {
      return;
    }
    const nextUnitId = this.normalizeUnitId(unitPublicId);
    if (!nextUnitId || nextUnitId === this.normalizeUnitId(line.unitPublicId)) {
      return;
    }
    const unit = this.units().find((u) => this.normalizeUnitId(u.publicId) === nextUnitId);
    this.updateLocalLine(line.publicId, {
      unitPublicId: nextUnitId,
      unitNameAr: unit?.nameAr ?? line.unitNameAr,
      unitNameEn: unit?.nameEn ?? line.unitNameEn,
    });
  }

  protected removeLine(line: InventoryTransferLineDto): void {
    this.markDirty();
    this.lines.update((rows) => rows.filter((l) => l.publicId !== line.publicId));
    this.lineSerialDrafts.update((m) => {
      const next = { ...m };
      delete next[line.publicId];
      return next;
    });
  }

  protected saveDraft(): void {
    if (!this.canAccessPage() || this.form.invalid) {
      this.revealFieldErrors();
      this.form.markAllAsTouched();
      return;
    }
    if (this.lines().length === 0) {
      this.error.set(this.i18n.translate('inventoryTransferForm.postNeedsLines'));
      return;
    }
    const missingSerial = this.lines().filter(
      (line) => this.lineIsSerialProduct(line) && !this.resolveSerialForLine(line),
    );
    if (missingSerial.length > 0) {
      this.revealFieldErrors();
      this.error.set(this.i18n.translate('inventoryTransferForm.errorSerialMissingBeforeSave'));
      return;
    }
    this.saving.set(true);
    this.persistAllToServer()
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('inventoryTransferForm.saveSuccess'));
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected postTransfer(): void {
    if (!this.canPickProducts()) {
      this.validateWarehousesForPick();
      return;
    }
    if (this.form.invalid) {
      this.revealFieldErrors();
      this.form.markAllAsTouched();
      return;
    }
    if (this.lines().length === 0) {
      this.error.set(this.i18n.translate('inventoryTransferForm.postNeedsLines'));
      return;
    }
    const missingSerial = this.lines().filter(
      (line) => this.lineIsSerialProduct(line) && !this.resolveSerialForLine(line),
    );
    if (missingSerial.length > 0) {
      this.revealFieldErrors();
      this.error.set(this.i18n.translate('inventoryTransferForm.errorSerialMissingBeforePost'));
      return;
    }
    this.posting.set(true);
    this.persistAllToServer()
      .pipe(
        switchMap((pid) => this.transfersApi.getByPublicId(pid)),
        switchMap((detail) => {
          if (detail.fulfillmentStatus !== InventoryTransferFulfillmentStatus.Draft) {
            return of(detail);
          }
          if (!detail.lines.length) {
            return throwError(() => new Error('POST_NEEDS_LINES'));
          }
          return this.transfersApi.post(detail.publicId).pipe(
            switchMap(() => this.transfersApi.getByPublicId(detail.publicId)),
          );
        }),
        finalize(() => this.posting.set(false)),
      )
      .subscribe({
        next: (detail) => {
          writeTransferLineSerialCache(detail.publicId, detail.lines);
          void this.router.navigate(['/app/inventory/transfers', detail.publicId, 'receive']);
        },
        error: (err) => {
          if (err instanceof Error && err.message === 'POST_NEEDS_LINES') {
            this.error.set(this.i18n.translate('inventoryTransferForm.postNeedsLines'));
            return;
          }
          this.error.set(this.resolveError(err));
        },
      });
  }

  private resetLineDraft(): void {
    this.lineDraft.reset({
      productPublicId: '',
      unitPublicId: '',
      qty: 1,
      serialNo: '',
      batchPublicId: '',
    });
    this.lineDraft.markAsUntouched();
    this.lineDraft.markAsPristine();
    this.productSearch.set('');
    this.productId.set('');
    this.selectedProductDetail.set(null);
    this.draftBatches.set([]);
    this.draftSerialNo.set('');
    this.draftBatchPublicId.set('');
    this.draftUnitPublicId.set('');
    this.draftQty.set('1');
  }

  private buildLocalLine(detail: ProductDetailDto): InventoryTransferLineDto {
    const v = this.lineDraft.getRawValue();
    const unitId = this.normalizeUnitId(v.unitPublicId) || this.normalizeUnitId(detail.baseUnitPublicId);
    const unit = this.units().find((u) => this.normalizeUnitId(u.publicId) === unitId);
    const batchId = this.draftBatchPublicId().trim() || null;
    const batch = this.draftBatches().find((b) => b.publicId === batchId);
    const serial =
      this.draftSerialNo().trim() ||
      v.serialNo?.trim() ||
      this.lineDraft.controls.serialNo.value.trim() ||
      null;
    const qty = detail.hasSerial ? SERIAL_PRODUCT_QTY : v.qty;

    return {
      publicId: newLocalLineId(),
      productPublicId: detail.publicId,
      productCode: detail.code,
      productNameAr: detail.nameAr,
      productNameEn: detail.nameEn,
      productVariantPublicId: null,
      productVariantCode: null,
      unitPublicId: unitId,
      unitNameAr: unit?.nameAr ?? '',
      unitNameEn: unit?.nameEn ?? '',
      batchPublicId: batchId,
      batchNo: batch?.batchNo ?? null,
      serialNo: serial,
      expectedQty: qty,
      receivedQty: 0,
      remainingQty: qty,
      lineNote: null,
    };
  }

  private updateLocalLine(
    linePublicId: string,
    patch: Partial<Pick<InventoryTransferLineDto, 'serialNo' | 'expectedQty' | 'remainingQty' | 'unitPublicId' | 'unitNameAr' | 'unitNameEn'>>,
  ): void {
    this.markDirty();
    this.lines.update((rows) =>
      rows.map((l) => (l.publicId === linePublicId ? { ...l, ...patch } : l)),
    );
  }

  private resolveSerialForLine(line: InventoryTransferLineDto): string | null {
    const fromLine = line.serialNo?.trim();
    if (fromLine) {
      return fromLine;
    }
    const fromDraft = this.lineSerialDrafts()[line.publicId]?.trim();
    if (fromDraft) {
      return fromDraft;
    }
    const transferId = this.transferPublicId();
    if (transferId) {
      const cached = mergeTransferLinesWithSerialCache(transferId, [line])[0]?.serialNo?.trim();
      if (cached) {
        return cached;
      }
    }
    return null;
  }

  private lineToPayload(line: InventoryTransferLineDto) {
    const serial = this.resolveSerialForLine(line);
    const batch = line.batchPublicId?.trim();
    return {
      productPublicId: line.productPublicId,
      productVariantPublicId: line.productVariantPublicId,
      unitPublicId: this.normalizeUnitId(line.unitPublicId),
      qty: line.expectedQty,
      serialNo: serial || null,
      serialNumbers: serial ? [serial] : null,
      batchPublicId: batch || null,
    };
  }

  private linePersistFingerprint(line: InventoryTransferLineDto): string {
    return [
      line.productPublicId,
      this.normalizeUnitId(line.unitPublicId),
      String(line.expectedQty),
      line.batchPublicId ?? '',
      line.serialNo?.trim().toLowerCase() ?? '',
    ].join('|');
  }

  /** API detail often omits serialNo; restore from pre-save rows by product/qty/batch/serial. */
  private mergeLinesAfterPersist(
    beforeSave: InventoryTransferLineDto[],
    fromServer: InventoryTransferLineDto[],
  ): InventoryTransferLineDto[] {
    const pool = [...beforeSave];

    return fromServer.map((serverLine) => {
      if (serverLine.serialNo?.trim()) {
        const idx = pool.findIndex((l) => this.linePersistFingerprint(l) === this.linePersistFingerprint(serverLine));
        if (idx >= 0) {
          pool.splice(idx, 1);
        }
        return serverLine;
      }

      const idx = pool.findIndex(
        (local) =>
          local.productPublicId === serverLine.productPublicId &&
          this.normalizeUnitId(local.unitPublicId) === this.normalizeUnitId(serverLine.unitPublicId) &&
          local.expectedQty === serverLine.expectedQty &&
          (local.batchPublicId ?? null) === (serverLine.batchPublicId ?? null) &&
          Boolean(local.serialNo?.trim()),
      );
      if (idx < 0) {
        return serverLine;
      }

      const [local] = pool.splice(idx, 1);
      return {
        ...serverLine,
        serialNo: local.serialNo,
        batchNo: serverLine.batchNo ?? local.batchNo,
      };
    });
  }

  /** Create/update header and sync all lines to the server. */
  private persistAllToServer(): Observable<string> {
    return this.ensureDraft().pipe(
      switchMap((pid) => {
        const current = this.lines();
        let linesBeforeSave = mergeTransferLinesWithSerialCache('draft-local', [...current]);
        const persistedIds = new Set(
          current.filter((l) => !isLocalLineId(l.publicId)).map((l) => l.publicId),
        );
        const toRemove = this.persistedLineIdsAtSave().filter((id) => !persistedIds.has(id));
        const toAdd = current.filter((l) => isLocalLineId(l.publicId));
        const toUpdate = current.filter((l) => !isLocalLineId(l.publicId));

        const removeOps = toRemove.map((lineId) => this.transfersApi.removeLine(pid, lineId));
        const updateOps = toUpdate.map((line) =>
          this.transfersApi.updateLine(pid, line.publicId, this.lineToPayload(line)),
        );
        const addOps = toAdd.map((line) =>
          this.transfersApi.addLine(pid, this.lineToPayload(line)),
        );

        const allOps = [...removeOps, ...updateOps, ...addOps];
        const sync$ =
          allOps.length > 0
            ? from(allOps).pipe(concatMap((op) => op), toArray())
            : of([]);

        return sync$.pipe(
          switchMap(() => this.transfersApi.getByPublicId(pid)),
          map((detail) => {
            let mergedLines = this.mergeLinesAfterPersist(linesBeforeSave, detail.lines);
            mergedLines = mergeTransferLinesWithSerialCache(pid, mergedLines);
            writeTransferLineSerialCache(pid, mergedLines);
            this.applyDetailFromServer({ ...detail, lines: mergedLines }, { redirectIfNotDraft: false });
            const wasNew = this.isCreate();
            if (wasNew && detail.publicId) {
              this.isCreate.set(false);
              this.transferPublicId.set(detail.publicId);
              void this.router.navigate(['/app/inventory/transfers', detail.publicId, 'edit'], {
                replaceUrl: true,
              });
            }
            return pid;
          }),
        );
      }),
    );
  }

  private ensureDraft(): Observable<string> {
    const existing = this.transferPublicId();
    if (existing) {
      const payload = this.buildUpdatePayload();
      return this.transfersApi.update(existing, payload).pipe(map(() => existing));
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return EMPTY;
    }
    const v = this.form.getRawValue();
    return this.transfersApi
      .create({
        fromWarehousePublicId: v.fromWarehousePublicId,
        toWarehousePublicId: v.toWarehousePublicId,
        transferDate: this.isoDateTime(v.transferDate),
        stockRequestPublicId: this.stockRequestPublicIdForLink(),
      })
      .pipe(
        switchMap((newId) => {
          this.transferPublicId.set(newId);
          this.isCreate.set(false);
          return this.transfersApi.update(newId, this.buildUpdatePayload()).pipe(map(() => newId));
        }),
      );
  }

  private loadLookups(): void {
    forkJoin({
      warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      units: this.unitsApi.lookup().pipe(catchError(() => of([]))),
      catalog: this.loadProductCatalog(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ warehouses, units, catalog }) => {
        this.warehouses.set(warehouses);
        this.units.set(units);
        this.productOptions.set(catalog);
      });
  }

  private loadProductCatalog(): Observable<OpeningBalanceProductOption[]> {
    return forkJoin({
      lookup: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      list: this.loadAllProductListItems(),
    }).pipe(
      map(({ lookup, list }) => mergeLookupWithListBarcodes(lookup, list)),
      catchError(() => of([] as OpeningBalanceProductOption[])),
    );
  }

  private loadAllProductListItems(): Observable<ProductListItemDto[]> {
    return this.productsApi
      .listPaged({
        pageNumber: 1,
        pageSize: PRODUCT_CATALOG_PAGE_SIZE,
        includeInactive: false,
      })
      .pipe(
        switchMap((first) => {
          const pages = first.totalPages ?? 0;
          if (pages <= 1) {
            return of(first.items ?? []);
          }
          const rest = Array.from({ length: pages - 1 }, (_, i) =>
            this.productsApi.listPaged({
              pageNumber: i + 2,
              pageSize: PRODUCT_CATALOG_PAGE_SIZE,
              includeInactive: false,
            }),
          );
          return forkJoin(rest).pipe(
            map((results) => [
              ...(first.items ?? []),
              ...results.flatMap((r) => r.items ?? []),
            ] as ProductListItemDto[]),
          );
        }),
      );
  }

  private loadTransfer(publicId: string): void {
    this.loading.set(true);
    this.transfersApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (detail) => this.applyDetailFromServer(detail),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private applyDetailFromServer(
    detail: InventoryTransferDetailDto,
    options?: { redirectIfNotDraft?: boolean },
  ): void {
    if (
      options?.redirectIfNotDraft !== false &&
      detail.fulfillmentStatus !== InventoryTransferFulfillmentStatus.Draft
    ) {
      void this.router.navigate(['/app/inventory/transfers', detail.publicId, 'receive']);
      return;
    }
    this.transferPublicId.set(detail.publicId);
    this.isCreate.set(false);
    this.referenceCode.set(detail.code);
    const lines = mergeTransferLinesWithSerialCache(detail.publicId, detail.lines);
    this.lines.set(lines);
    writeTransferLineSerialCache(detail.publicId, lines);
    this.lineSerialDrafts.set({});
    this.persistedLineIdsAtSave.set(lines.map((l) => l.publicId));
    this.isDirty.set(false);
    this.enrichProductTracking(lines.map((l) => l.productPublicId));
    for (const line of lines) {
      if (line.serialNo?.trim()) {
        this.productTrackingById.update((m) => ({
          ...m,
          [line.productPublicId]: { hasSerial: true, hasBatch: m[line.productPublicId]?.hasBatch ?? false },
        }));
      }
    }
    this.form.patchValue({
      fromWarehousePublicId: detail.fromWarehousePublicId,
      toWarehousePublicId: detail.toWarehousePublicId,
      transferDate: detail.transferDate.slice(0, 10),
      transportResponsible: detail.transportResponsible ?? '',
      notes: detail.notes ?? '',
      expectedArrivalUtc: detail.expectedArrivalUtc?.slice(0, 10) ?? '',
      shippingCostEstimate: detail.shippingCostEstimate,
      hasTransportInsurance: detail.hasTransportInsurance,
    });
    this.loadBalances(detail.fromWarehousePublicId);
    this.syncWarehouseSignals();
  }

  private loadProductDetail(publicId: string): void {
    this.productsApi.getByPublicId(publicId).subscribe({
      next: (detail) => {
        this.selectedProductDetail.set(detail);
        const unitId = this.normalizeUnitId(detail.baseUnitPublicId);
        this.productTrackingById.update((m) => ({
          ...m,
          [detail.publicId]: { hasSerial: detail.hasSerial, hasBatch: detail.hasBatch },
        }));
        const patch: Partial<{
          unitPublicId: string;
          qty: number;
          serialNo: string;
          batchPublicId: string;
        }> = {
          unitPublicId: unitId,
          batchPublicId: '',
          serialNo: '',
        };
        this.draftUnitPublicId.set(unitId);
        this.draftQty.set(detail.hasSerial ? String(SERIAL_PRODUCT_QTY) : '1');
        this.draftSerialNo.set('');
        this.draftBatchPublicId.set('');
        if (detail.hasSerial) {
          patch.qty = SERIAL_PRODUCT_QTY;
        }
        this.lineDraft.patchValue(patch);
        if (detail.hasBatch) {
          this.loadDraftBatches(publicId);
        }
      },
      error: (err) => this.error.set(this.resolveError(err)),
    });
  }

  private enrichProductTracking(productPublicIds: readonly string[]): void {
    const unique = [...new Set(productPublicIds.map((id) => id.trim()).filter(Boolean))];
    const missing = unique.filter((id) => !this.productTrackingById()[id]);
    if (missing.length === 0) {
      return;
    }
    forkJoin(
      missing.map((id) =>
        this.productsApi.getByPublicId(id).pipe(catchError(() => of(null as ProductDetailDto | null))),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((details) => {
        this.productTrackingById.update((m) => {
          const next = { ...m };
          for (const d of details) {
            if (d) {
              next[d.publicId] = { hasSerial: d.hasSerial, hasBatch: d.hasBatch };
            }
          }
          return next;
        });
      });
  }

  private loadDraftBatches(productPublicId: string): void {
    const wh = this.form.controls.fromWarehousePublicId.value;
    if (!wh) {
      this.draftBatches.set([]);
      return;
    }
    this.batchesLoading.set(true);
    this.batchesApi
      .listPaged({ pageNumber: 1, pageSize: 100, warehousePublicId: wh, productPublicId })
      .pipe(
        catchError(() => of({ items: [], pageNumber: 1, pageSize: 100, totalCount: 0, totalPages: 0 })),
        finalize(() => this.batchesLoading.set(false)),
      )
      .subscribe((res) => this.draftBatches.set(res.items ?? []));
  }

  private loadBalances(warehousePublicId: string): void {
    if (!warehousePublicId) {
      return;
    }
    this.balancesApi
      .listPaged({ pageNumber: 1, pageSize: 200, warehousePublicId })
      .pipe(catchError(() => of({ items: [], pageNumber: 1, pageSize: 200, totalCount: 0, totalPages: 0 })))
      .subscribe((res) => this.balances.set(res.items ?? []));
  }

  private buildUpdatePayload() {
    const v = this.form.getRawValue();
    return {
      transferDate: this.isoDateTime(v.transferDate),
      transportResponsible: v.transportResponsible || null,
      notes: v.notes || null,
      expectedArrivalUtc: v.expectedArrivalUtc ? this.isoDateTime(v.expectedArrivalUtc) : null,
      shippingCostEstimate: v.shippingCostEstimate,
      hasTransportInsurance: v.hasTransportInsurance,
    };
  }

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private isoDateTime(dateOnly: string): string {
    return `${dateOnly}T12:00:00Z`;
  }

  private resolveError(err: unknown): string {
    return resolveInventoryTransferError(err, this.i18n);
  }
}
