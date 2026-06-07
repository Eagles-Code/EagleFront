import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  authHasStockRequestCreatePermission,
} from '../../../core/inventory/stock-request-permissions';
import { StockRequestsService } from '../../../core/inventory/stock-requests.service';
import {
  filterOpeningBalanceProducts,
  toOpeningBalanceProductOption,
  type OpeningBalanceProductOption,
} from '../../../core/products/product-opening-catalog.util';
import { ProductsService } from '../../../core/products/products.service';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import { resolveStockRequestError } from './stock-request-error.util';

interface DraftLine {
  id: string;
  productPublicId: string;
  requestedQty: number;
  notes: string;
}

@Component({
  selector: 'app-stock-request-create',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './stock-request-create.component.html',
  styleUrl: './stock-request-create.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockRequestCreateComponent {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(StockRequestsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly products = signal<OpeningBalanceProductOption[]>([]);
  protected readonly lines = signal<DraftLine[]>([]);
  protected readonly productSearch = signal('');

  protected readonly filteredProducts = computed(() =>
    filterOpeningBalanceProducts(this.products(), this.productSearch(), 30),
  );

  protected readonly form = this.fb.nonNullable.group({
    requestingWarehousePublicId: ['', Validators.required],
    supplyingWarehousePublicId: ['', Validators.required],
  });

  constructor() {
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
        this.products.set(products.map((p) => toOpeningBalanceProductOption(p)));
        this.addLine();
      });
  }

  protected canCreate(): boolean {
    return authHasStockRequestCreatePermission(this.auth);
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected productLabel(p: OpeningBalanceProductOption): string {
    const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
    return `${name} (${p.code})`;
  }

  protected onProductSearch(value: string): void {
    this.productSearch.set(value);
  }

  protected addLine(): void {
    this.lines.update((list) => [
      ...list,
      { id: crypto.randomUUID(), productPublicId: '', requestedQty: 1, notes: '' },
    ]);
  }

  protected removeLine(id: string): void {
    this.lines.update((list) => list.filter((l) => l.id !== id));
  }

  protected updateLineProduct(id: string, productPublicId: string): void {
    this.lines.update((list) =>
      list.map((l) => (l.id === id ? { ...l, productPublicId } : l)),
    );
  }

  protected updateLineQty(id: string, value: string): void {
    const qty = Number(value);
    if (!Number.isFinite(qty) || qty <= 0) {
      return;
    }
    this.lines.update((list) => list.map((l) => (l.id === id ? { ...l, requestedQty: qty } : l)));
  }

  protected updateLineNotes(id: string, notes: string): void {
    this.lines.update((list) => list.map((l) => (l.id === id ? { ...l, notes } : l)));
  }

  protected saveDraft(andSubmit = false): void {
    if (!this.canCreate() || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    if (v.requestingWarehousePublicId === v.supplyingWarehousePublicId) {
      this.error.set(this.i18n.translate('stockRequestForm.sameWarehouse'));
      return;
    }
    const validLines = this.lines().filter((l) => l.productPublicId && l.requestedQty > 0);
    if (validLines.length === 0) {
      this.error.set(this.i18n.translate('stockRequestForm.linesRequired'));
      return;
    }

    this.saving.set(true);
    this.error.set(null);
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

  private resolveError(err: unknown): string {
    return resolveStockRequestError(err, this.i18n);
  }
}
