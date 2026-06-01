import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { CurrencyLookupService } from '../../../../core/currencies/currency-lookup.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { PriceListLookupItem } from '../../../../core/models/price-list.model';
import type { ProductPriceDetailDto } from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import { PriceListsService } from '../../../../core/price-lists/price-lists.service';
import { ProductsService } from '../../../../core/products/products.service';
import { UnitsService } from '../../../../core/units/units.service';
import { bilingualLabel, localizedPair, resolveProductFormApiError } from '../../product.util';
import { bindProductTabLoad } from './product-tab-load.util';

@Component({
  selector: 'app-product-prices-tab',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './product-prices-tab.component.html',
  styleUrls: ['../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductPricesTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  private readonly priceListsApi = inject(PriceListsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly rows = signal<ProductPriceDetailDto[]>([]);
  protected readonly priceLists = signal<PriceListLookupItem[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly adding = signal(false);
  protected readonly lang = this.i18n.lang;

  protected readonly addForm = this.fb.nonNullable.group({
    priceListPublicId: ['', Validators.required],
    unitPublicId: [''],
    currencyPublicId: ['', Validators.required],
    price: [0, [Validators.required, Validators.min(0.01)]],
    minQty: [1, [Validators.required, Validators.min(0.0001)]],
  });

  constructor() {
    bindProductTabLoad(() => this.productPublicId(), () => this.load());
    this.priceListsApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.priceLists.set(items),
    });
    this.unitsApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.units.set(items),
    });
    this.currencyLookup.getLookup().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.currencies.set(items),
    });
  }

  load(): void {
    this.loading.set(true);
    this.productsApi
      .listPrices(this.productPublicId())
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.rows.set(items),
        error: (err) => {
          this.rows.set([]);
          this.saveFailed.emit(this.resolveError(err));
        },
      });
  }

  priceListLabel(row: ProductPriceDetailDto): string {
    const fromRow = localizedPair(row.priceListNameAr, row.priceListNameEn, this.lang());
    if (fromRow) {
      return fromRow;
    }
    const pl = this.priceLists().find((p) => p.publicId === row.priceListPublicId);
    return pl ? this.optionLabel(pl.nameAr, pl.nameEn) : '—';
  }

  unitLabel(row: ProductPriceDetailDto): string {
    const fromRow = localizedPair(row.unitNameAr, row.unitNameEn, this.lang());
    if (fromRow) {
      return fromRow;
    }
    if (!row.unitPublicId) {
      return '—';
    }
    const u = this.units().find((x) => x.publicId === row.unitPublicId);
    return u ? this.optionLabel(u.nameAr, u.nameEn) : '—';
  }

  currencyLabel(row: ProductPriceDetailDto): string {
    const fromRow = localizedPair(row.currencyNameAr, row.currencyNameEn, this.lang());
    if (fromRow) {
      return fromRow;
    }
    const c = this.currencies().find((x) => x.publicId === row.currencyPublicId);
    if (c) {
      return this.optionLabel(c.nameAr, c.nameEn);
    }
    return row.currencyCode || '—';
  }

  optionLabel(ar: string, en: string): string {
    return bilingualLabel(ar, en, this.lang());
  }

  trySave(): void {
    if (!this.canSave()) {
      return;
    }
    if (this.addForm.invalid) {
      this.addForm.markAllAsTouched();
      const priceCtrl = this.addForm.controls.price;
      if (priceCtrl.hasError('min')) {
        this.saveFailed.emit(this.i18n.translate('productForm.validation.priceMin'));
      } else if (this.addForm.controls.priceListPublicId.hasError('required')) {
        this.saveFailed.emit(this.i18n.translate('productForm.validation.priceListRequired'));
      } else if (this.addForm.controls.currencyPublicId.hasError('required')) {
        this.saveFailed.emit(this.i18n.translate('productForm.validation.currencyRequired'));
      } else {
        this.saveFailed.emit(this.i18n.translate('productForm.validation.priceRequired'));
      }
      return;
    }
    this.addPrice();
  }

  addPrice(): void {
    if (!this.canSave() || this.addForm.invalid) {
      this.addForm.markAllAsTouched();
      return;
    }
    const v = this.addForm.getRawValue();
    this.adding.set(true);
    this.productsApi
      .createPrice(this.productPublicId(), {
        priceListPublicId: v.priceListPublicId,
        unitPublicId: v.unitPublicId || null,
        currencyPublicId: v.currencyPublicId,
        price: Number(v.price),
        minQty: Number(v.minQty),
      })
      .pipe(finalize(() => this.adding.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.addForm.reset({ priceListPublicId: '', unitPublicId: '', currencyPublicId: '', price: 0, minQty: 1 });
          this.load();
          this.saved.emit();
        },
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  toggleActive(row: ProductPriceDetailDto): void {
    if (!this.canSave()) {
      return;
    }
    this.productsApi
      .updatePrice(this.productPublicId(), row.publicId, {
        priceListPublicId: row.priceListPublicId,
        unitPublicId: row.unitPublicId,
        currencyPublicId: row.currencyPublicId,
        price: row.price,
        minQty: row.minQty,
        isActive: !row.isActive,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  deleteRow(row: ProductPriceDetailDto): void {
    if (!this.canSave() || !globalThis.confirm?.(this.i18n.translate('productForm.confirmDeletePrice'))) {
      return;
    }
    this.productsApi
      .deletePrice(this.productPublicId(), row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    return resolveProductFormApiError(err, this.i18n);
  }
}
