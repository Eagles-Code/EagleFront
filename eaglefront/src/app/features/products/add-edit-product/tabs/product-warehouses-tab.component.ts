import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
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
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './product-warehouses-tab.component.html',
  styleUrls: ['../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductWarehousesTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  private readonly warehousesApi = inject(WarehousesService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly rows = signal<ProductWarehouseLinkDto[]>([]);
  protected readonly warehouseLookups = signal<WarehouseLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly linking = signal(false);
  protected readonly lang = this.i18n.lang;

  protected readonly linkForm = this.fb.nonNullable.group({
    warehousePublicId: [''],
  });

  constructor() {
    bindProductTabLoad(() => this.productPublicId(), () => this.load());
    this.warehousesApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.warehouseLookups.set(items),
    });
  }

  load(): void {
    this.loading.set(true);
    this.productsApi
      .listWarehouses(this.productPublicId())
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.rows.set(items),
        error: () => this.rows.set([]),
      });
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
    const wh = this.linkForm.controls.warehousePublicId.value.trim();
    if (!wh) {
      this.saveFailed.emit(this.i18n.translate('productForm.linkWarehousePlaceholder'));
      return;
    }
    this.linkWarehouse();
  }

  linkWarehouse(): void {
    const wh = this.linkForm.controls.warehousePublicId.value.trim();
    if (!wh || !this.canSave()) {
      return;
    }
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
