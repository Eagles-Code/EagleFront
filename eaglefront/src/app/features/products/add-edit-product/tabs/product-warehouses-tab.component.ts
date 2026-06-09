import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { authHasInventoryBalanceViewPermission } from '../../../../core/inventory/inventory-balance-permissions';
import { authHasInventoryMovementViewPermission } from '../../../../core/inventory/inventory-movement-permissions';
import { ProductInventorySnapshotService } from '../../../../core/inventory/product-inventory-snapshot.service';
import {
  aggregateOnHandQtyByWarehouse,
  enrichProductWarehouseLinks,
  formatInventoryQty,
} from '../../../../core/inventory/product-inventory-qty.util';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { ProductWarehouseLinkDto } from '../../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { ProductsService } from '../../../../core/products/products.service';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { bilingualLabel, localizedPair } from '../../product.util';
import { bindProductTabLoad } from './product-tab-load.util';

@Component({
  selector: 'app-product-warehouses-tab',
  imports: [ReactiveFormsModule, TranslatePipe, RouterLink, FormFieldFooterComponent],
  templateUrl: './product-warehouses-tab.component.html',
  styleUrls: ['../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductWarehousesTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly productsApi = inject(ProductsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly inventorySnapshot = inject(ProductInventorySnapshotService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();
  /** Emitted when warehouse links or inventory balances were reloaded. */
  readonly inventoryRefreshed = output<void>();

  protected readonly rows = signal<ProductWarehouseLinkDto[]>([]);
  protected readonly warehouseLookups = signal<WarehouseLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly linking = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly lang = this.i18n.lang;

  protected readonly linkForm = this.fb.nonNullable.group({
    warehousePublicId: ['', Validators.required],
  });

  constructor() {
    bindProductTabLoad(() => this.productPublicId(), () => this.load());
    this.warehousesApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.warehouseLookups.set(items),
    });
  }

  protected canViewInventoryBalances(): boolean {
    return authHasInventoryBalanceViewPermission(this.auth);
  }

  protected canViewInventoryMovements(): boolean {
    return authHasInventoryMovementViewPermission(this.auth);
  }

  protected itemLedgerQueryParams(warehousePublicId: string): Record<string, string> {
    return {
      productPublicId: this.productPublicId().trim(),
      warehousePublicId: warehousePublicId.trim(),
    };
  }

  load(): void {
    const pid = this.productPublicId().trim();
    if (!pid) {
      this.rows.set([]);
      return;
    }
    this.loading.set(true);
    const useBalances = this.canViewInventoryBalances();
    forkJoin({
      links: this.productsApi.listWarehouses(pid),
      balances: useBalances ? this.inventorySnapshot.listBalancesForProduct(pid) : of([]),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ links, balances }) => {
          const byWarehouse = aggregateOnHandQtyByWarehouse(balances);
          this.rows.set(enrichProductWarehouseLinks(links, byWarehouse, useBalances));
          this.inventoryRefreshed.emit();
        },
        error: () => {
          this.rows.set([]);
        },
      });
  }

  protected formatAvailableQty(row: ProductWarehouseLinkDto): string {
    if (row.availableQty === null || row.availableQty === undefined) {
      return '—';
    }
    return formatInventoryQty(row.availableQty, this.lang());
  }

  warehouseName(row: ProductWarehouseLinkDto): string {
    return localizedPair(row.warehouseNameAr, row.warehouseNameEn, this.lang());
  }

  locationLabel(row: ProductWarehouseLinkDto): string {
    return localizedPair(row.locationAr, row.locationEn, this.lang()) || '—';
  }

  lookupLabel(w: WarehouseLookupItem): string {
    return bilingualLabel(w.nameAr, w.nameEn, this.lang());
  }

  trySave(): void {
    if (this.linkForm.invalid) {
      this.showFieldErrors.set(true);
      this.linkForm.markAllAsTouched();
      return;
    }
    this.linkWarehouse();
  }

  linkWarehouse(): void {
    if (!this.canSave() || this.linkForm.invalid) {
      this.showFieldErrors.set(true);
      this.linkForm.markAllAsTouched();
      return;
    }
    this.showFieldErrors.set(false);
    const wh = this.linkForm.controls.warehousePublicId.value.trim();
    this.linking.set(true);
    this.productsApi
      .linkWarehouse(this.productPublicId(), wh)
      .pipe(finalize(() => this.linking.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.linkForm.reset({ warehousePublicId: '' });
          this.load();
          this.saved.emit();
        },
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  unlink(row: ProductWarehouseLinkDto): void {
    if (!this.canSave()) {
      return;
    }
    const msg = this.i18n.translate('productForm.confirmUnlinkWarehouse');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.productsApi
      .unlinkWarehouse(this.productPublicId(), row.warehousePublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('productForm.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
