import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators, type AbstractControl } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, finalize, forkJoin, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { authHasStockRequestCreatePermission } from '../../../core/inventory/stock-request-permissions';
import { StockRequestsService } from '../../../core/inventory/stock-requests.service';
import type { InventoryBalanceListItemDto } from '../../../core/inventory/inventory-balance.model';
import { InventoryBalancesService } from '../../../core/inventory/inventory-balances.service';
import {
  filterOpeningBalanceProducts,
  findExactOpeningBalanceProduct,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../core/products/products.service';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { AppFilterAutocompleteOpenDirective } from '../../../core/forms/inputs/app-filter-autocomplete-open.directive';
import { resolveStockRequestError } from './stock-request-error.util';

const PRODUCT_SEARCH_DEBOUNCE_MS = 300;
const SUPPLY_BALANCE_PAGE_SIZE = 500;

interface DraftLine {
  id: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  requestedQty: number;
  notes: string;
}

@Component({
  selector: 'app-stock-request-create',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, DecimalPipe, FormFieldFooterComponent,
    AppDateInputComponent,
  
    AppFilterAutocompleteOpenDirective,
  ],
  templateUrl: './stock-request-create.component.html',
  styleUrls: [
    '../inventory-transfers/_inventory-document-form.scss',
    '../inventory-transfers/add-edit-inventory-transfer/add-edit-inventory-transfer.component.scss',
    './stock-request-create.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockRequestCreateComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  @ViewChild('productSearchInput') private productSearchInput?: ElementRef<HTMLInputElement>;

  private readonly fb = inject(FormBuilder);
  private readonly api = inject(StockRequestsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly balancesApi = inject(InventoryBalancesService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productSearchRequest = new Subject<string>();
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly addingLine = signal(false);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly productOptions = signal<OpeningBalanceProductOption[]>([]);
  protected readonly apiProductHints = signal<OpeningBalanceProductOption[]>([]);
  protected readonly productCatalogLoading = signal(false);
  protected readonly lines = signal<DraftLine[]>([]);
  protected readonly balances = signal<InventoryBalanceListItemDto[]>([]);
  protected readonly balancesLoading = signal(false);
  protected readonly productSearch = signal('');
  protected readonly productId = signal('');
  protected readonly productPickerOpen = signal(false);
  protected readonly showFieldErrors = signal(false);
  private readonly isDirty = signal(false);
  private readonly requestingWarehouseId = signal('');
  private readonly supplyingWarehouseId = signal('');

  protected readonly hasUnsavedChanges = computed(() => this.isDirty());

  protected readonly warehouseFieldErrorKeys: Record<string, string> = {
    required: 'stockRequestForm.validationWarehouseRequired',
    sameWarehouse: 'stockRequestForm.sameWarehouse',
  };

  protected readonly lineDraftProductErrorKeys: Record<string, string> = {
    required: 'stockRequestForm.errorProductRequired',
    notFound: 'stockRequestForm.productSearchEmpty',
  };

  protected readonly lineDraftQtyErrorKeys: Record<string, string> = {
    min: 'stockRequestForm.invalidQty',
    required: 'stockRequestForm.invalidQty',
    exceedsBalance: 'stockRequestForm.errorQtyExceedsBalanceField',
  };

  protected readonly requestDateErrorKeys: Record<string, string> = {
    required: 'stockRequestForm.validationRequestDateRequired',
  };

  protected readonly lineDraft = this.fb.nonNullable.group({
    productPublicId: ['', Validators.required],
    requestedQty: [1, [Validators.required, Validators.min(0.0001)]],
    notes: [''],
  });

  protected readonly form = this.fb.nonNullable.group({
    requestingWarehousePublicId: ['', Validators.required],
    supplyingWarehousePublicId: ['', Validators.required],
    requestDate: [this.todayIso(), Validators.required],
    transportResponsible: [''],
  });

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

  protected readonly warehousesPickState = computed(() => {
    const requesting = this.requestingWarehouseId();
    const supplying = this.supplyingWarehouseId();
    if (!requesting || !supplying) {
      return 'missing' as const;
    }
    if (requesting === supplying) {
      return 'same' as const;
    }
    return 'ready' as const;
  });

  protected readonly canPickProducts = computed(() => this.warehousesPickState() === 'ready');

  protected readonly totalItems = computed(() => this.lines().length);
  protected readonly totalQty = computed(() =>
    this.lines().reduce((sum, line) => sum + line.requestedQty, 0),
  );

  constructor() {
    effect(() => {
      if (!this.canCreate()) {
        toastPermissionWarning(this.toast, this.i18n.translate('stockRequestForm.noPermission'), 'stock-request-create-perm-0');
      }
    });

    if (!this.canCreate()) {
      this.loading.set(false);
      return;
    }

    forkJoin({
      warehouses: this.warehousesApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
      products: this.productsApi.lookup({ includeInactive: false }).pipe(catchError(() => of([]))),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe(({ warehouses, products }) => {
        this.warehouses.set(warehouses);
        this.productOptions.set(products.map((p) => toOpeningBalanceProductOption(p)));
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

    this.syncWarehouseSignals();
    this.form.controls.requestingWarehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.onWarehouseChange());
    this.form.controls.supplyingWarehousePublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.onWarehouseChange());
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.markDirty());
  }

  protected canCreate(): boolean {
    return authHasStockRequestCreatePermission(this.auth);
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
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

  protected lineProductName(line: DraftLine): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected availableBalance(productPublicId: string): number {
    const supplying = this.supplyingWarehouseId();
    if (!supplying) {
      return 0;
    }
    const hit = this.balances().find(
      (b) =>
        b.warehousePublicId === supplying &&
        b.productPublicId === productPublicId &&
        !b.productVariantPublicId,
    );
    if (!hit) {
      return 0;
    }
    return Math.max(0, hit.onHandQty - hit.reservedQty);
  }

  protected draftAvailableBalance(): number | null {
    const productId = this.productId() || this.lineDraft.controls.productPublicId.value;
    return productId ? this.availableBalance(productId) : null;
  }

  protected draftBalanceHintText(): string | null {
    const balance = this.draftAvailableBalance();
    if (balance === null) {
      return null;
    }
    return `${this.i18n.translate('stockRequestForm.colBalance')}: ${balance.toLocaleString(undefined, { maximumFractionDigits: 4 })}`;
  }

  protected focusProductSearch(): void {
    if (!this.canPickProducts()) {
      this.validateWarehousesForPick();
      return;
    }
    queueMicrotask(() => this.productSearchInput?.nativeElement?.focus());
  }

  protected onProductSearchBlur(): void {
    queueMicrotask(() => this.productPickerOpen.set(false));
  }

  protected onProductSearchInput(value: string): void {
    this.productSearch.set(value);
    this.productId.set('');
    this.lineDraft.patchValue({ productPublicId: '' });
    this.clearControlError(this.lineDraft.controls.productPublicId, 'required');
    this.clearControlError(this.lineDraft.controls.productPublicId, 'notFound');
    this.productPickerOpen.set(value.trim().length > 0);
    if (!value.trim()) {
      this.apiProductHints.set([]);
    }
    this.productSearchRequest.next(value);
  }

  protected onProductSearchKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    this.tryResolveProductFromSearch();
  }

  protected selectProduct(p: OpeningBalanceProductOption): void {
    this.productId.set(p.publicId);
    this.lineDraft.patchValue({ productPublicId: p.publicId });
    this.clearControlError(this.lineDraft.controls.productPublicId, 'required');
    this.clearControlError(this.lineDraft.controls.productPublicId, 'notFound');
    this.productSearch.set(this.productOptionLabel(p));
    this.productPickerOpen.set(false);
    this.apiProductHints.set([]);
  }

  protected addLine(): void {
    if (!this.canPickProducts()) {
      this.validateWarehousesForPick();
      return;
    }
    if (!this.productId()) {
      const resolved = this.tryResolveProductFromSearch();
      if (!resolved) {
        this.setControlError(this.lineDraft.controls.productPublicId, 'required');
        return;
      }
    }
    this.lineDraft.markAllAsTouched();
    if (this.lineDraft.invalid) {
      this.showFieldErrors.set(true);
      return;
    }
    const v = this.lineDraft.getRawValue();
    const product = this.productOptions().find((p) => p.publicId === v.productPublicId)
      ?? this.apiProductHints().find((p) => p.publicId === v.productPublicId);
    if (!product) {
      this.setControlError(this.lineDraft.controls.productPublicId, 'notFound');
      return;
    }
    const qtyError = this.validateLineQty(
      product.publicId,
      v.requestedQty,
      undefined,
      this.productOptionLabel(product),
    );
    if (qtyError) {
      this.setControlError(this.lineDraft.controls.requestedQty, 'exceedsBalance');
      this.error.set(qtyError);
      return;
    }
    this.clearControlError(this.lineDraft.controls.requestedQty, 'exceedsBalance');
    this.lines.update((list) => [
      ...list,
      {
        id: crypto.randomUUID(),
        productPublicId: product.publicId,
        productCode: product.code,
        productNameAr: product.nameAr,
        productNameEn: product.nameEn,
        requestedQty: v.requestedQty,
        notes: v.notes.trim(),
      },
    ]);
    this.markDirty();
    this.resetLineDraft();
    this.focusProductSearch();
  }

  protected removeLine(id: string): void {
    this.lines.update((list) => list.filter((l) => l.id !== id));
    this.markDirty();
  }

  protected updateLineQty(id: string, value: string): void {
    const qty = Number(value);
    if (!Number.isFinite(qty) || qty <= 0) {
      return;
    }
    const line = this.lines().find((l) => l.id === id);
    if (!line) {
      return;
    }
    const qtyError = this.validateLineQty(line.productPublicId, qty, id);
    if (qtyError) {
      this.error.set(qtyError);
      return;
    }
    this.lines.update((list) => list.map((l) => (l.id === id ? { ...l, requestedQty: qty } : l)));
    this.markDirty();
  }

  protected updateLineNotes(id: string, notes: string): void {
    this.lines.update((list) => list.map((l) => (l.id === id ? { ...l, notes } : l)));
    this.markDirty();
  }

  protected saveDraft(andSubmit = false): void {
    if (!this.canCreate()) {
      return;
    }
    if (this.form.invalid) {
      this.revealFieldErrors();
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    if (v.requestingWarehousePublicId === v.supplyingWarehousePublicId) {
      this.setControlError(this.form.controls.supplyingWarehousePublicId, 'sameWarehouse', true);
      this.error.set(this.i18n.translate('stockRequestForm.sameWarehouse'));
      return;
    }
    const validLines = this.lines().filter((l) => l.productPublicId && l.requestedQty > 0);
    if (validLines.length === 0) {
      this.error.set(this.i18n.translate('stockRequestForm.linesRequired'));
      return;
    }
    const balanceError = this.validateAllLinesAgainstBalance(validLines);
    if (balanceError) {
      this.error.set(balanceError);
      return;
    }

    this.saving.set(true);
    this.api
      .create({
        requestingWarehousePublicId: v.requestingWarehousePublicId,
        supplyingWarehousePublicId: v.supplyingWarehousePublicId,
        lines: validLines.map((l) => ({
          productPublicId: l.productPublicId,
          requestedQty: l.requestedQty,
          notes: l.notes.trim() || null,
        })),
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (publicId) => {
          this.isDirty.set(false);
          if (andSubmit) {
            this.api
              .submit(publicId)
              .pipe(takeUntilDestroyed(this.destroyRef))
              .subscribe({
                next: () => void this.router.navigate(['/app/inventory/stock-requests', publicId]),
                error: (err) => {
                  void this.router.navigate(['/app/inventory/stock-requests', publicId]);
                  this.error.set(this.resolveError(err));
                },
              });
            return;
          }
          void this.router.navigate(['/app/inventory/stock-requests', publicId]);
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private todayIso(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private markDirty(): void {
    this.isDirty.set(true);
  }

  private syncWarehouseSignals(): void {
    this.requestingWarehouseId.set(this.form.controls.requestingWarehousePublicId.value);
    this.supplyingWarehouseId.set(this.form.controls.supplyingWarehousePublicId.value);
  }

  private onWarehouseChange(): void {
    const wasReady = this.canPickProducts();
    this.syncWarehouseSignals();
    this.clearControlError(this.form.controls.supplyingWarehousePublicId, 'sameWarehouse');
    const supplying = this.form.controls.supplyingWarehousePublicId.value;
    if (supplying) {
      this.loadSupplyBalances(supplying);
    } else {
      this.balances.set([]);
    }
    if (!wasReady && this.canPickProducts()) {
      queueMicrotask(() => this.focusProductSearch());
    }
  }

  private loadSupplyBalances(warehousePublicId: string): void {
    if (!warehousePublicId) {
      this.balances.set([]);
      return;
    }
    this.balancesLoading.set(true);
    this.balancesApi
      .listPaged({ pageNumber: 1, pageSize: SUPPLY_BALANCE_PAGE_SIZE, warehousePublicId })
      .pipe(
        catchError(() => of({ items: [] as InventoryBalanceListItemDto[], pageNumber: 1, pageSize: SUPPLY_BALANCE_PAGE_SIZE, totalCount: 0, totalPages: 0 })),
        finalize(() => this.balancesLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => this.balances.set(res.items ?? []));
  }

  private totalRequestedQty(productPublicId: string, excludeLineId?: string): number {
    return this.lines()
      .filter((l) => l.productPublicId === productPublicId && l.id !== excludeLineId)
      .reduce((sum, l) => sum + l.requestedQty, 0);
  }

  private validateLineQty(
    productPublicId: string,
    qty: number,
    excludeLineId?: string,
    productLabel?: string,
  ): string | null {
    const available = this.availableBalance(productPublicId);
    const totalRequested = this.totalRequestedQty(productPublicId, excludeLineId) + qty;
    if (totalRequested > available) {
      const line = this.lines().find((l) => l.productPublicId === productPublicId);
      const label = productLabel ?? (line ? this.lineProductName(line) : productPublicId);
      return this.i18n.translate('stockRequestForm.errorQtyExceedsBalance', {
        product: label,
        available,
        requested: totalRequested,
      });
    }
    return null;
  }

  private validateAllLinesAgainstBalance(lines: DraftLine[]): string | null {
    const totals = new Map<string, number>();
    for (const line of lines) {
      totals.set(line.productPublicId, (totals.get(line.productPublicId) ?? 0) + line.requestedQty);
    }
    for (const [productPublicId, totalRequested] of totals) {
      const available = this.availableBalance(productPublicId);
      if (totalRequested > available) {
        const line = lines.find((l) => l.productPublicId === productPublicId);
        const label = line ? this.lineProductName(line) : productPublicId;
        return this.i18n.translate('stockRequestForm.errorQtyExceedsBalance', {
          product: label,
          available,
          requested: totalRequested,
        });
      }
    }
    return null;
  }

  private resetLineDraft(): void {
    this.lineDraft.reset({ productPublicId: '', requestedQty: 1, notes: '' });
    this.lineDraft.markAsUntouched();
    this.lineDraft.markAsPristine();
    this.productSearch.set('');
    this.productId.set('');
  }

  private tryResolveProductFromSearch(): boolean {
    const q = this.productSearch().trim();
    if (!q) {
      return false;
    }
    const exact = findExactOpeningBalanceProduct(this.productOptions(), q)
      ?? findExactOpeningBalanceProduct(this.apiProductHints(), q);
    if (exact) {
      this.selectProduct(exact);
      return true;
    }
    const suggestions = this.filteredProductSuggestions();
    if (suggestions.length === 1) {
      this.selectProduct(suggestions[0]);
      return true;
    }
    return false;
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
    if (this.warehousesPickState() === 'same') {
      this.setControlError(this.form.controls.supplyingWarehousePublicId, 'sameWarehouse', true);
    }
  }

  private resolveError(err: unknown): string {
    return resolveStockRequestError(err, this.i18n);
  }
}
