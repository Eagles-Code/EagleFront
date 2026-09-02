import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { EMPTY, Subject, forkJoin, from, of } from 'rxjs';
import { catchError, concatMap, debounceTime, finalize, map, switchMap, toArray } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { authHasInventoryBalanceCreatePermission } from '../../../core/inventory/inventory-balance-permissions';
import { authHasInventoryMovementViewPermission } from '../../../core/inventory/inventory-movement-permissions';
import type { InventoryBalanceListItemDto } from '../../../core/inventory/inventory-balance.model';
import { InventoryBalancesService } from '../../../core/inventory/inventory-balances.service';
import type { InventoryBatchListItemDto } from '../../../core/inventory/inventory-batch.model';
import { InventoryBatchesService } from '../../../core/inventory/inventory-batches.service';
import {
  consolidateOpeningBalanceDraftLines,
  openingBalanceDraftGroupKey,
} from '../../../core/inventory/inventory-opening-balance-consolidate.util';
import type { InventoryOpeningBalanceDraftLine } from '../../../core/inventory/inventory-opening-balance.model';
import { InventoryOpeningBalancePreflightService } from '../../../core/inventory/inventory-opening-balance-preflight.service';
import { InventoryOpeningBalancesService } from '../../../core/inventory/inventory-opening-balances.service';
import { InventorySerialStatus } from '../../../core/inventory/inventory-serial.model';
import { SerialLookupService } from '../../../core/inventory/serial-lookup.service';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type {
  ProductDetailDto,
  ProductListItemDto,
  ProductVariantDetailDto,
} from '../../../core/models/product.model';
import type { UnitLookupItem } from '../../../core/models/unit.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import {
  type OpeningBalanceProductOption,
  filterOpeningBalanceProducts,
  findExactOpeningBalanceProduct,
  mergeLookupWithListBarcodes,
  toOpeningBalanceProductOption,
} from '../../../core/products/product-opening-catalog.util';
import {
  formatPriceForInput,
  resolveProductDefaultUnitLabel,
} from '../../../core/products/product-pricing.util';
import { parseDecimalInput, sanitizeDecimalInput } from '../../../core/util/sanitize-decimal-input';
import {
  hasDuplicateSerialNumbers,
  parseSerialNumbersFromText,
  singleSerialFromInput,
} from '../../../core/util/parse-serial-numbers';
import { buildCurrencyLookupMap } from '../../accounts/account-currency.util';
import { ProductsService } from '../../../core/products/products.service';
import { UnitsService } from '../../../core/units/units.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { SerialVerifyPanelComponent } from '../../../shared/serial-verify-panel/serial-verify-panel.component';
import { ReportCurrencyService } from '../../accounting-reports/report-currency.service';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import {
  movementDateIsoFromDateOnly,
  preflightIssueMessage,
  resolveInventoryOpeningBalanceError,
} from '../inventory-opening-balance-error.util';

let draftIdSeq = 0;
const SERIAL_PRODUCT_QTY = 1;
const PRODUCT_CATALOG_PAGE_SIZE = 200;
const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const SERIAL_LOOKUP_DEBOUNCE_MS = 350;
type BatchEntryMode = 'existing' | 'new';

@Component({
  selector: 'app-inventory-opening-balance',
  imports: [TranslatePipe, FormsModule, RouterLink, AppDateInputComponent, SerialVerifyPanelComponent,
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './inventory-opening-balance.component.html',
  styleUrl: './inventory-opening-balance.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryOpeningBalanceComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  @ViewChild('productSearchInput') private productSearchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('quantityInput') private quantityInput?: ElementRef<HTMLInputElement>;
  @ViewChild('serialNumberInput') private serialNumberInput?: ElementRef<HTMLInputElement>;

  protected readonly i18n = inject(I18nService);
  private readonly productSearchRequest = new Subject<string>();
  private readonly serialLookupRequest = new Subject<void>();
  private readonly auth = inject(AuthService);
  private readonly openingApi = inject(InventoryOpeningBalancesService);
  private readonly batchesApi = inject(InventoryBatchesService);
  private readonly preflightApi = inject(InventoryOpeningBalancePreflightService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly balancesApi = inject(InventoryBalancesService);
  private readonly unitsApi = inject(UnitsService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reportCurrency = inject(ReportCurrencyService);
  private readonly serialLookup = inject(SerialLookupService);

  protected readonly warehouseId = signal('');
  protected readonly movementDate = signal(this.todayIsoDate());
  protected readonly productId = signal('');
  protected readonly productSearch = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly quantity = signal('');
  protected readonly serialNumber = signal('');
  protected readonly serialLookupKey = signal<string | null>(null);
  protected readonly serialLookupParams = signal<Record<string, string>>({});
  protected readonly serialLookupVariant = signal<'info' | 'ok' | 'warn'>('info');
  protected readonly variantId = signal('');
  protected readonly variants = signal<ProductVariantDetailDto[]>([]);
  protected readonly variantsLoading = signal(false);
  protected readonly batchMode = signal<BatchEntryMode>('existing');
  protected readonly batchPublicId = signal('');
  protected readonly existingBatches = signal<InventoryBatchListItemDto[]>([]);
  protected readonly batchesLoading = signal(false);
  protected readonly newBatchNo = signal('');
  protected readonly batchProductionDate = signal('');
  protected readonly batchExpiryDate = signal('');
  protected readonly unitCost = signal('');
  protected readonly notes = signal('');
  protected readonly unitDisplayLabel = signal('—');
  protected readonly productPricingLoading = signal(false);
  protected readonly selectedProductDetail = signal<ProductDetailDto | null>(null);
  protected readonly openingBalancePosted = signal(false);
  protected readonly openingBalanceCheckLoading = signal(false);
  protected readonly draftLines = signal<InventoryOpeningBalanceDraftLine[]>([]);
  protected readonly saving = signal(false);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productCatalogLoading = signal(false);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);

  protected readonly currencyByKey = computed(() => buildCurrencyLookupMap(this.currencies()));

  protected readonly currencyDisplayLabel = computed(() =>
    this.reportCurrency.defaultCurrencyLabel(this.i18n.lang()),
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

  /** Draft lines + current form row (qty × unit cost) while typing. */
  protected readonly totalOpeningBalanceValue = computed(() => {
    const saved = this.draftLines().reduce((sum, line) => sum + line.quantityBase * line.unitCost, 0);
    const cost = parseDecimalInput(this.unitCost());
    const qty = this.requiresSerialTracking()
      ? this.serialNumber().trim()
        ? SERIAL_PRODUCT_QTY
        : 0
      : parseDecimalInput(this.quantity());
    const pending =
      qty !== null && qty > 0 && cost !== null && cost >= 0 ? qty * cost : 0;
    return saved + pending;
  });

  protected readonly selectedWarehouse = computed(() =>
    this.warehouses().find((w) => w.publicId === this.warehouseId()),
  );

  protected readonly requiresSerialTracking = computed(
    () => this.selectedProductDetail()?.hasSerial === true,
  );

  protected readonly requiresBatchTracking = computed(
    () => this.selectedProductDetail()?.hasBatch === true,
  );

  protected readonly requiresVariantTracking = computed(() => {
    const d = this.selectedProductDetail();
    return d?.isVariantProduct === true || (d?.variantCount ?? 0) > 0;
  });

  protected readonly productBlocksEntry = computed(() => {
    const d = this.selectedProductDetail();
    if (d != null && d.trackInventory === false) {
      return true;
    }
    return this.openingBalancePosted();
  });

  protected readonly productStatusMessage = computed(() => {
    const d = this.selectedProductDetail();
    if (!d) {
      return null;
    }
    if (!d.trackInventory) {
      return this.i18n.translate('inventoryOpeningBalance.errorNotTracked');
    }
    if (this.openingBalancePosted()) {
      return this.i18n.translate('inventoryOpeningBalance.productStatusAlreadyPosted');
    }
    if (this.requiresVariantTracking() && !this.variantId().trim()) {
      return this.i18n.translate('inventoryOpeningBalance.productStatusVariant');
    }
    if (this.requiresSerialTracking()) {
      return this.i18n.translate('inventoryOpeningBalance.productStatusSerial');
    }
    if (this.requiresBatchTracking()) {
      return this.i18n.translate('inventoryOpeningBalance.productStatusBatch');
    }
    return this.i18n.translate('inventoryOpeningBalance.productStatusReady');
  });

  protected readonly selectedProductEditLink = computed(() => {
    const id = this.productId().trim();
    return id ? ['/app/products/products', id, 'edit'] : null;
  });

  constructor() {
    effect(() => {
      if (!this.hasCreatePermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('inventoryOpeningBalance.noPermission'), 'inventory-opening-balance-perm-0');
      }
    });

    this.productSearchRequest
      .pipe(
        debounceTime(PRODUCT_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.apiProductHints.set([]);
            return EMPTY;
          }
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
          const serialNo = this.serialNumber().trim();
          const productId = this.productId().trim();
          if (!serialNo || !productId || !this.requiresSerialTracking()) {
            return EMPTY;
          }
          return this.serialLookup.lookup(serialNo, { productPublicId: productId }).pipe(
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((lookup) => {
        if (!lookup) {
          return;
        }
        if (lookup.found && lookup.exactMatch) {
          const statusKey =
            lookup.exactMatch.status === InventorySerialStatus.ReturnedForService
              ? 'inventorySerialManagement.statusReturnedForService'
              : lookup.exactMatch.status === InventorySerialStatus.Sold
                ? 'inventorySerialManagement.statusSold'
                : 'inventorySerialManagement.statusInStock';
          this.serialLookupKey.set('serialLookup.found');
          this.serialLookupParams.set({ status: this.i18n.translate(statusKey) });
          this.serialLookupVariant.set('warn');
        } else {
          this.serialLookupKey.set('serialLookup.notFound');
          this.serialLookupParams.set({});
          this.serialLookupVariant.set('ok');
        }
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasCreatePermission(): boolean {
    return authHasInventoryBalanceCreatePermission(this.auth);
  }

  protected hasMovementViewPermission(): boolean {
    return authHasInventoryMovementViewPermission(this.auth);
  }

  protected onWarehouseChange(value: string): void {
    this.warehouseId.set(value);
    const prod = this.productId().trim();
    if (prod) {
      this.loadProductPricing(prod);
      this.loadBatchesForProduct(prod);
      this.refreshOpeningBalancePosted();
    } else {
      this.openingBalancePosted.set(false);
    }
  }

  protected onMovementDateChange(value: string): void {
    this.movementDate.set(value);
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productId.set('');
    this.selectedProductDetail.set(null);
    this.openingBalancePosted.set(false);
    this.unitCost.set('');
    this.serialNumber.set('');
    this.variantId.set('');
    this.variants.set([]);
    this.resetBatchFields();
    this.unitDisplayLabel.set('—');
    this.productPickerOpen.set(value.trim().length > 0);
    if (!value.trim()) {
      this.apiProductHints.set([]);
    }
    this.productSearchRequest.next(value);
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

  protected focusProductSearch(): void {
    this.productSearchInput?.nativeElement?.focus();
  }

  protected selectProduct(p: OpeningBalanceProductOption): void {
    this.productId.set(p.publicId);
    this.productSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.apiProductHints.set([]);
    this.loadProductPricing(p.publicId);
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

  protected onQuantityInput(value: string): void {
    this.quantity.set(sanitizeDecimalInput(value, 4));
  }

  protected onQuantityKeydown(event: KeyboardEvent): void {
    this.blockNonNumericKey(event);
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    this.addToDraft();
  }

  protected onSerialNumberKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    this.addToDraft();
  }

  protected onUnitCostInput(value: string): void {
    this.unitCost.set(sanitizeDecimalInput(value, 4));
  }

  protected blockNonNumericKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const controlKeys = [
      'Backspace',
      'Delete',
      'Tab',
      'Enter',
      'Escape',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'Home',
      'End',
    ];
    if (controlKeys.includes(event.key)) {
      return;
    }
    if (/^\d$/.test(event.key)) {
      return;
    }
    if (event.key === '.' || event.key === ',') {
      const input = event.target as HTMLInputElement | null;
      const val = input?.value ?? '';
      if (!val.includes('.') && !val.includes(',')) {
        return;
      }
    }
    event.preventDefault();
  }

  protected onNotesInput(value: string): void {
    this.notes.set(value);
  }

  protected onSerialNumberInput(value: string): void {
    this.serialNumber.set(value);
    this.serialLookupRequest.next();
  }

  protected onVariantChange(value: string): void {
    this.variantId.set(value);
    const prod = this.productId().trim();
    if (prod) {
      this.loadBatchesForProduct(prod);
      this.refreshOpeningBalancePosted();
    }
  }

  protected onBatchModeChange(value: string): void {
    this.batchMode.set(value === 'new' ? 'new' : 'existing');
    this.batchPublicId.set('');
    this.newBatchNo.set('');
  }

  protected onBatchSelect(value: string): void {
    this.batchPublicId.set(value);
  }

  protected onNewBatchNoInput(value: string): void {
    this.newBatchNo.set(value);
  }

  protected onBatchProductionDateChange(value: string): void {
    this.batchProductionDate.set(value);
  }

  protected onBatchExpiryDateChange(value: string): void {
    this.batchExpiryDate.set(value);
  }

  protected variantOptionLabel(v: ProductVariantDetailDto): string {
    const name = this.i18n.lang() === 'en' ? v.nameEn : v.nameAr;
    return v.code ? `${name} (${v.code})` : name;
  }

  protected batchOptionLabel(b: InventoryBatchListItemDto): string {
    const parts = [b.batchNo];
    if (b.expiryDate) {
      parts.push(b.expiryDate);
    }
    parts.push(`×${this.formatQty(b.qtyOnHand)}`);
    return parts.join(' · ');
  }

  protected addToDraft(): void {
    const detail = this.selectedProductDetail();
    if (!detail) {
      this.error.set(this.i18n.translate('inventoryOpeningBalance.errorProductRequired'));
      return;
    }
    if (detail.hasSerial) {
      const serials = parseSerialNumbersFromText(this.serialNumber());
      if (serials.length === 0) {
        this.error.set(this.i18n.translate('inventoryOpeningBalance.errorSerialRequired'));
        return;
      }
      if (hasDuplicateSerialNumbers(serials)) {
        this.error.set(this.i18n.translate('inventoryOpeningBalance.errorSerialDuplicate'));
        return;
      }
      if (serials.length > 1) {
        this.addSerialLinesToDraft(serials, detail);
        return;
      }
    }
    const parsed = this.buildDraftLineFromForm();
    if (!parsed.ok) {
      this.error.set(parsed.message);
      return;
    }
    this.commitDraftLine(parsed.line, parsed.keepProductContext, detail);
  }

  protected removeDraftLine(id: string): void {
    this.draftLines.update((lines) => lines.filter((l) => l.id !== id));
  }

  protected saveAll(): void {
    const lines = consolidateOpeningBalanceDraftLines(this.draftLines());
    if (lines.length === 0) {
      this.error.set(this.i18n.translate('inventoryOpeningBalance.errorDraftEmpty'));
      return;
    }
    if (!this.hasCreatePermission()) {
      return;
    }
    this.saving.set(true);
    from(lines)
      .pipe(
        concatMap((line) =>
          this.preflightApi
            .check({
              warehousePublicId: line.warehousePublicId,
              productPublicId: line.productPublicId,
              productVariantPublicId: line.productVariantPublicId,
              trackInventory: true,
              hasSerial: (line.serialNumbers?.length ?? 0) > 0,
              draftLines: [],
            })
            .pipe(
              switchMap((issues) => {
                const blocking = issues.find((i) => i.blocking);
                if (blocking) {
                  return of({
                    line,
                    ok: false as const,
                    err: preflightIssueMessage(blocking.code, this.i18n),
                  });
                }
                return this.resolveLineForSave(line).pipe(
                  switchMap((resolved) =>
                    this.productsApi
                      .linkWarehouse(resolved.productPublicId, resolved.warehousePublicId)
                      .pipe(
                        catchError(() => of(undefined)),
                        switchMap(() =>
                          this.openingApi.create({
                            warehousePublicId: resolved.warehousePublicId,
                            productPublicId: resolved.productPublicId,
                            productVariantPublicId: resolved.productVariantPublicId,
                            quantityBase: resolved.quantityBase,
                            unitCost: resolved.unitCost,
                            movementDate: resolved.movementDate,
                            serialNumbers: resolved.serialNumbers,
                            batchPublicId: resolved.batchPublicId,
                          }),
                        ),
                        map(() => ({ line, ok: true as const })),
                        catchError((err: unknown) => of({ line, ok: false as const, err })),
                      ),
                  ),
                );
              }),
            ),
        ),
        toArray(),
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (results) => {
          const failed = results.filter((r) => !r.ok);
          const succeeded = results.filter((r) => r.ok);
          if (succeeded.length > 0) {
            const okGroupKeys = new Set(
              succeeded.map((r) => openingBalanceDraftGroupKey(r.line)),
            );
            this.draftLines.update((draft) =>
              draft.filter((l) => !okGroupKeys.has(openingBalanceDraftGroupKey(l))),
            );
            this.refreshOpeningBalancePosted();
          }
          if (failed.length === 0) {
            this.success.set(this.i18n.translate('inventoryOpeningBalance.saveSuccess'));
            return;
          }
          if (succeeded.length > 0) {
            this.success.set(
              this.i18n.translate('inventoryOpeningBalance.savePartial', {
                ok: succeeded.length,
                fail: failed.length,
              }),
            );
          }
          const firstErr = failed[0]?.err;
          const errParts = [
            typeof firstErr === 'string' ? firstErr : this.resolveError(firstErr),
            failed.length > 0
              ? this.i18n.translate('inventoryOpeningBalance.savePartialSerialHint')
              : '',
          ].filter(Boolean);
          this.error.set(errParts.join(' '));
        },
      });
  }

  protected movementsQueryParams(): Record<string, string> {
    const params: Record<string, string> = {};
    const wh = this.warehouseId().trim();
    if (wh) {
      params['warehousePublicId'] = wh;
    }
    const prod = this.productId().trim();
    if (prod) {
      params['productPublicId'] = prod;
    }
    return params;
  }

  protected itemLedgerQueryParams(): Record<string, string> {
    return this.movementsQueryParams();
  }

  protected productOptionLabel(p: OpeningBalanceProductOption): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return p.code ? `${name} (${p.code})` : name;
  }

  protected warehouseOptionLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected formatMoney(amount: number): string {
    return this.reportCurrency.formatAmount(amount, this.i18n.lang());
  }

  protected lineTotal(line: InventoryOpeningBalanceDraftLine): number {
    return line.quantityBase * line.unitCost;
  }

  protected formatQty(qty: number): string {
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return qty.toLocaleString(locale, { maximumFractionDigits: 2 });
  }

  protected serialSummary(line: InventoryOpeningBalanceDraftLine): string | null {
    const first = line.serialNumbers?.[0]?.trim();
    return first || null;
  }

  protected variantSummary(line: InventoryOpeningBalanceDraftLine): string | null {
    return line.variantLabel?.trim() || null;
  }

  protected batchSummary(line: InventoryOpeningBalanceDraftLine): string | null {
    return line.batchNo?.trim() || null;
  }

  private todayIsoDate(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private ensureUserThenLoad(): void {
    this.reportCurrency
      .ensureContext()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });

    const loadLookups = () => {
      this.productCatalogLoading.set(true);
      forkJoin({
        warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
        units: this.unitsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
        currencies: this.currencyLookup.getLookup().pipe(catchError(() => of([]))),
        catalog: this.loadProductCatalog(),
      })
        .pipe(
          finalize(() => this.productCatalogLoading.set(false)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: ({ warehouses, units, currencies, catalog }) => {
            this.warehouses.set(warehouses);
            this.units.set(units);
            this.currencies.set(currencies);
            this.productOptions.set(catalog);
          },
        });
    };

    loadLookups();
    const u = this.auth.user();
    if (!u?.permissions?.length) {
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    }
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
    this.error.set(this.i18n.translate('inventoryOpeningBalance.errorProductNotFound'));
    this.productPickerOpen.set(true);
  }

  private loadProductCatalog() {
    return forkJoin({
      lookup: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      list: this.loadAllProductListItems(),
    }).pipe(
      map(({ lookup, list }) => mergeLookupWithListBarcodes(lookup, list)),
      catchError(() => of([] as OpeningBalanceProductOption[])),
    );
  }

  private loadAllProductListItems() {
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

  private loadProductPricing(productPublicId: string): void {
    this.productPricingLoading.set(true);
    this.selectedProductDetail.set(null);
    this.unitCost.set('');
    this.serialNumber.set('');
    this.unitDisplayLabel.set('—');

    const warehousePublicId = this.warehouseId().trim();
    const lang = this.i18n.lang() === 'en' ? 'en' : 'ar';

    this.productsApi
      .getByPublicId(productPublicId)
      .pipe(
        switchMap((detail) => {
          const unitId = detail.baseUnitPublicId?.trim();
          if (!unitId) {
            return forkJoin({
              detail: of(detail),
              pricing: of(null),
              balance: warehousePublicId
                ? this.balancesApi
                    .listPaged({
                      pageNumber: 1,
                      pageSize: 1,
                      warehousePublicId,
                      productPublicId,
                    })
                    .pipe(
                      map((page) => page.items?.[0] ?? null),
                      catchError(() => of(null as InventoryBalanceListItemDto | null)),
                    )
                : of(null as InventoryBalanceListItemDto | null),
            });
          }
          return forkJoin({
            detail: of(detail),
            pricing: this.productsApi.getPricing(productPublicId, unitId).pipe(catchError(() => of(null))),
            balance: warehousePublicId
              ? this.balancesApi
                  .listPaged({
                    pageNumber: 1,
                    pageSize: 1,
                    warehousePublicId,
                    productPublicId,
                  })
                  .pipe(
                    map((page) => page.items?.[0] ?? null),
                    catchError(() => of(null as InventoryBalanceListItemDto | null)),
                  )
              : of(null as InventoryBalanceListItemDto | null),
          });
        }),
        finalize(() => this.productPricingLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ detail, pricing, balance }) => {
          this.selectedProductDetail.set(detail);
          this.unitDisplayLabel.set(resolveProductDefaultUnitLabel(detail, this.units(), lang));
          this.variantId.set('');
          this.resetBatchFields();
          if (detail.hasSerial) {
            this.quantity.set(String(SERIAL_PRODUCT_QTY));
          }
          if (detail.isVariantProduct || detail.variantCount > 0) {
            this.loadVariantsForProduct(productPublicId);
          } else {
            this.variants.set([]);
          }
          if (detail.hasBatch) {
            this.loadBatchesForProduct(productPublicId);
          } else {
            this.existingBatches.set([]);
          }

          const cost = this.resolveUnitCostAmount(pricing?.purchasePrice ?? null, detail.purchasePrice, balance);
          if (cost !== null) {
            this.unitCost.set(formatPriceForInput(cost));
            return;
          }
          if (!pricing && detail.purchasePrice <= 0) {
            this.error.set(this.i18n.translate('inventoryOpeningBalance.noPurchasePriceHint'));
          }
          this.refreshOpeningBalancePosted(true);
        },
        error: () => {
          this.error.set(this.i18n.translate('inventoryOpeningBalance.errorProductPricing'));
        },
      });
  }

  private resolveUnitCostAmount(
    pricingPurchase: number | null,
    productPurchasePrice: number,
    balance: InventoryBalanceListItemDto | null,
  ): number | null {
    if (pricingPurchase != null && Number.isFinite(pricingPurchase) && pricingPurchase >= 0) {
      return pricingPurchase;
    }
    if (Number.isFinite(productPurchasePrice) && productPurchasePrice > 0) {
      return productPurchasePrice;
    }
    if (balance) {
      if (Number.isFinite(balance.lastCost) && balance.lastCost > 0) {
        return balance.lastCost;
      }
      if (Number.isFinite(balance.averageCost) && balance.averageCost > 0) {
        return balance.averageCost;
      }
    }
    return null;
  }

  private resolveError(err: unknown): string {
    return resolveInventoryOpeningBalanceError(err, this.i18n);
  }

  private resetBatchFields(): void {
    this.batchMode.set('existing');
    this.batchPublicId.set('');
    this.newBatchNo.set('');
    this.batchProductionDate.set('');
    this.batchExpiryDate.set('');
  }

  private loadVariantsForProduct(productPublicId: string): void {
    this.variantsLoading.set(true);
    this.productsApi
      .listVariants(productPublicId, { pageNumber: 1, pageSize: 200, includeInactive: false })
      .pipe(
        finalize(() => this.variantsLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (page) => this.variants.set(page.items ?? []),
        error: () => this.variants.set([]),
      });
  }

  private loadBatchesForProduct(productPublicId: string): void {
    const wh = this.warehouseId().trim();
    if (!wh) {
      this.existingBatches.set([]);
      return;
    }
    this.batchesLoading.set(true);
    this.batchesApi
      .listPaged({
        pageNumber: 1,
        pageSize: 100,
        warehousePublicId: wh,
        productPublicId,
        includeInactive: false,
      })
      .pipe(
        finalize(() => this.batchesLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (page) => {
          const variant = this.variantId().trim() || null;
          const items = (page.items ?? []).filter((b) => {
            const rowVariant = b.productVariantPublicId?.trim() || null;
            return !variant || rowVariant === variant;
          });
          this.existingBatches.set(items);
          if (items.length === 0) {
            this.batchMode.set('new');
          }
        },
        error: () => this.existingBatches.set([]),
      });
  }

  private buildDraftLineFromForm(serialOverride?: string):
    | { ok: true; line: InventoryOpeningBalanceDraftLine; keepProductContext: boolean }
    | { ok: false; message: string } {
    const wh = this.warehouseId().trim();
    if (!wh) {
      return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorWarehouseRequired') };
    }
    const prod = this.productId().trim();
    if (!prod) {
      return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorProductRequired') };
    }
    const detail = this.selectedProductDetail();
    if (!detail) {
      return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorProductRequired') };
    }
    if (!detail.trackInventory) {
      return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorNotTracked') };
    }

    const variantPid = this.variantId().trim() || null;
    if (this.requiresVariantTracking() && !variantPid) {
      return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorVariantRequired') };
    }

    const needsSerial = detail.hasSerial === true;
    const serial = serialOverride?.trim() || singleSerialFromInput(this.serialNumber());
    let qty: number;
    let serials: string[] | null = null;
    if (needsSerial) {
      if (!serial) {
        return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorSerialRequired') };
      }
      const duplicateInDraft = this.draftLines().some(
        (l) =>
          l.productPublicId === prod &&
          l.warehousePublicId === wh &&
          l.serialNumbers?.some((s) => s.toLowerCase() === serial.toLowerCase()),
      );
      if (duplicateInDraft) {
        return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorSerialDuplicate') };
      }
      qty = SERIAL_PRODUCT_QTY;
      serials = [serial];
    } else {
      const parsedQty = parseDecimalInput(this.quantity());
      if (parsedQty === null || parsedQty <= 0) {
        return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorQuantityInvalid') };
      }
      qty = parsedQty;
    }

    const cost = parseDecimalInput(this.unitCost());
    if (cost === null || cost < 0) {
      return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorCostInvalid') };
    }
    if (cost === 0 && qty > 0) {
      return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorValueMustBePositive') };
    }

    let batchPublicId: string | null = null;
    let batchNo: string | null = null;
    let pendingBatchCreate = null as InventoryOpeningBalanceDraftLine['pendingBatchCreate'];

    if (detail.hasBatch) {
      if (this.batchMode() === 'existing') {
        batchPublicId = this.batchPublicId().trim() || null;
        if (!batchPublicId) {
          return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorBatchRequired') };
        }
        const batch = this.existingBatches().find((b) => b.publicId === batchPublicId);
        batchNo = batch?.batchNo ?? null;
      } else {
        const no = this.newBatchNo().trim();
        if (!no) {
          return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorBatchRequired') };
        }
        batchNo = no;
        pendingBatchCreate = {
          warehousePublicId: wh,
          productPublicId: prod,
          productVariantPublicId: variantPid,
          batchNo: no,
          productionDate: this.batchProductionDate().trim() || null,
          expiryDate: this.batchExpiryDate().trim() || null,
          unitCost: cost,
        };
      }
    }

    const dateStr = this.movementDate().trim();
    if (!dateStr) {
      return { ok: false, message: this.i18n.translate('inventoryOpeningBalance.errorDateRequired') };
    }

    const lang = this.i18n.lang() === 'en' ? 'en' : 'ar';
    const unitLabel = resolveProductDefaultUnitLabel(detail, this.units(), lang);
    const whItem = this.selectedWarehouse();
    const prodItem = this.productOptions().find((p) => p.publicId === prod);
    const variantItem = variantPid ? this.variants().find((v) => v.publicId === variantPid) : null;

    const line: InventoryOpeningBalanceDraftLine = {
      id: `draft-${++draftIdSeq}`,
      warehousePublicId: wh,
      warehouseLabel: whItem ? this.warehouseOptionLabel(whItem) : wh,
      productPublicId: prod,
      productCode: prodItem?.code ?? '',
      productLabel: prodItem ? this.productOptionLabel(prodItem) : this.productSearch(),
      productVariantPublicId: variantPid,
      variantLabel: variantItem ? this.variantOptionLabel(variantItem) : null,
      quantityBase: qty,
      unitCost: cost,
      unitLabel,
      currencyCode: this.reportCurrency.defaultCurrencyCode(),
      movementDate: movementDateIsoFromDateOnly(dateStr),
      notes: this.notes().trim(),
      serialNumbers: serials,
      batchPublicId,
      batchNo,
      pendingBatchCreate,
    };

    return { ok: true, line, keepProductContext: needsSerial || detail.hasBatch };
  }

  private resetFormAfterDraftAdd(keepProductContext: boolean): void {
    this.serialNumber.set('');
    this.notes.set('');
    if (keepProductContext) {
      if (this.requiresSerialTracking()) {
        this.quantity.set(String(SERIAL_PRODUCT_QTY));
      }
      this.resetBatchFields();
      if (this.requiresBatchTracking()) {
        const prod = this.productId().trim();
        if (prod) {
          this.loadBatchesForProduct(prod);
        }
      }
      if (this.requiresSerialTracking()) {
        this.focusSerialNumberInput();
      }
      return;
    }
    this.quantity.set('');
    this.productId.set('');
    this.productSearch.set('');
    this.selectedProductDetail.set(null);
    this.variantId.set('');
    this.variants.set([]);
    this.unitCost.set('');
    this.resetBatchFields();
    this.existingBatches.set([]);
    this.unitDisplayLabel.set('—');
    this.focusProductSearch();
  }

  private refreshOpeningBalancePosted(focusAfter = false): void {
    const wh = this.warehouseId().trim();
    const prod = this.productId().trim();
    if (!wh || !prod) {
      this.openingBalancePosted.set(false);
      return;
    }
    this.openingBalanceCheckLoading.set(true);
    this.preflightApi
      .hasOpeningBalancePosted(wh, prod, this.variantId().trim() || null)
      .pipe(
        finalize(() => this.openingBalanceCheckLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((posted) => {
        this.openingBalancePosted.set(posted);
        if (focusAfter) {
          this.focusEntryFieldAfterProductReady();
        }
      });
  }

  private focusEntryFieldAfterProductReady(): void {
    queueMicrotask(() => {
      if (this.productBlocksEntry()) {
        return;
      }
      if (this.requiresSerialTracking()) {
        this.focusSerialNumberInput();
      } else {
        this.quantityInput?.nativeElement?.focus();
      }
    });
  }

  private focusSerialNumberInput(): void {
    queueMicrotask(() => this.serialNumberInput?.nativeElement?.focus());
  }

  private addSerialLinesToDraft(serials: readonly string[], detail: ProductDetailDto): void {
    let added = 0;
    let lastKeepContext = false;
    const tryNext = (index: number, draftLines: InventoryOpeningBalanceDraftLine[]): void => {
      if (index >= serials.length) {
        if (added > 0) {
          this.resetFormAfterDraftAdd(lastKeepContext);
          this.success.set(
            this.i18n.translate('inventoryOpeningBalance.draftSerialBatchAdded', { count: added }),
          );
        }
        return;
      }
      const serial = serials[index]!.trim();
      const parsed = this.buildDraftLineFromForm(serial);
      if (!parsed.ok) {
        this.error.set(parsed.message);
        if (added > 0) {
          this.resetFormAfterDraftAdd(lastKeepContext);
        }
        return;
      }
      this.preflightApi
        .check({
          warehousePublicId: parsed.line.warehousePublicId,
          productPublicId: parsed.line.productPublicId,
          productVariantPublicId: parsed.line.productVariantPublicId,
          trackInventory: detail.trackInventory,
          hasSerial: true,
          draftLines,
        })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (issues) => {
            const blocking = issues.find((i) => i.blocking);
            if (blocking) {
              this.error.set(preflightIssueMessage(blocking.code, this.i18n));
              if (added > 0) {
                this.resetFormAfterDraftAdd(lastKeepContext);
              }
              return;
            }
            const nextDraft = [...draftLines, parsed.line];
            this.draftLines.set(nextDraft);
            added += 1;
            lastKeepContext = parsed.keepProductContext;
            tryNext(index + 1, nextDraft);
          },
        });
    };
    tryNext(0, this.draftLines());
  }

  private commitDraftLine(
    line: InventoryOpeningBalanceDraftLine,
    keepProductContext: boolean,
    detail: ProductDetailDto,
  ): void {
    this.preflightApi
      .check({
        warehousePublicId: line.warehousePublicId,
        productPublicId: line.productPublicId,
        productVariantPublicId: line.productVariantPublicId,
        trackInventory: detail.trackInventory,
        hasSerial: detail.hasSerial,
        draftLines: this.draftLines(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (issues) => {
          const blocking = issues.find((i) => i.blocking);
          if (blocking) {
            this.error.set(preflightIssueMessage(blocking.code, this.i18n));
            return;
          }
          this.draftLines.update((lines) => [...lines, line]);
          this.resetFormAfterDraftAdd(keepProductContext);
        },
      });
  }

  private resolveLineForSave(line: InventoryOpeningBalanceDraftLine) {
    if (line.pendingBatchCreate) {
      return this.batchesApi.create(line.pendingBatchCreate).pipe(
        map((batchId) => ({
          ...line,
          batchPublicId: batchId,
          pendingBatchCreate: null,
        })),
      );
    }
    return of(line);
  }
}
