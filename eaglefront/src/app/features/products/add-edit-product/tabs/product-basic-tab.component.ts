import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BrandsService } from '../../../../core/brands/brands.service';
import { CategoriesService } from '../../../../core/categories/categories.service';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../../core/forms/locale-text.validators';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { BrandLookupItem } from '../../../../core/models/brand.model';
import type { CategoryLookupItem } from '../../../../core/models/category.model';
import {
  BarcodeType,
  ProductBarcodeKind,
  ProductType,
  type BarcodeTypeValue,
  type ProductBarcodeKindValue,
  type ProductDetailDto,
  type ProductTypeValue,
} from '../../../../core/models/product.model';
import type { TaxRateLookupDto } from '../../../../core/models/tax-rate.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import { ProductsService } from '../../../../core/products/products.service';
import { TaxRatesService } from '../../../../core/tax-rates/tax-rates.service';
import { UnitsService } from '../../../../core/units/units.service';
import { bilingualLabel, productLogoSrc } from '../../product.util';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

@Component({
  selector: 'app-product-basic-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './product-basic-tab.component.html',
  styleUrls: ['./product-basic-tab.component.scss', '../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductBasicTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly brandsApi = inject(BrandsService);
  private readonly categoriesApi = inject(CategoriesService);
  private readonly taxRatesApi = inject(TaxRatesService);
  protected readonly i18n = inject(I18nService);

  readonly isCreate = input.required<boolean>();
  readonly publicId = input<string | null>(null);
  readonly canSave = input(true);

  readonly detailLoaded = output<ProductDetailDto>();
  readonly created = output<string>();
  readonly saved = output<void>();
  readonly saveFailed = output<string>();
  readonly logoPreviewChange = output<string | null>();

  protected readonly ProductType = ProductType;
  protected readonly ProductBarcodeKind = ProductBarcodeKind;
  protected readonly BarcodeType = BarcodeType;
  protected readonly lang = this.i18n.lang;

  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly brands = signal<BrandLookupItem[]>([]);
  protected readonly categories = signal<CategoryLookupItem[]>([]);
  protected readonly taxRates = signal<TaxRateLookupDto[]>([]);
  protected readonly pendingLogoFile = signal<File | null>(null);
  protected readonly logoPreviewUrl = signal<string | null>(null);
  protected readonly serverLogoUrl = signal<string | null>(null);

  private logoObjectUrl: string | null = null;

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    sku: [''],
    barcode: [''],
    categoryPublicId: ['', Validators.required],
    brandPublicId: [''],
    productType: [ProductType.StockItem as ProductTypeValue],
    baseUnitPublicId: ['', Validators.required],
    purchaseUnitPublicId: [''],
    salesUnitPublicId: [''],
    taxRatePublicId: [''],
    barcodeBehaviorType: [ProductBarcodeKind.NormalScan as ProductBarcodeKindValue],
    defaultBarcodeType: [BarcodeType.Local as BarcodeTypeValue],
    minStockQty: [0],
    reorderQty: [0],
    trackInventory: [true],
    allowNegativeStock: [false],
    hasExpiry: [false],
    hasBatch: [false],
    hasSerial: [false],
    isVariantProduct: [false],
    isActive: [true],
  });

  constructor() {
    this.loadLookups();
    this.form.controls.isActive.disable({ emitEvent: false });
  }

  patchFromDetail(d: ProductDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      sku: d.sku ?? '',
      barcode: d.barcode ?? '',
      categoryPublicId: d.categoryPublicId,
      brandPublicId: d.brandPublicId ?? '',
      productType: d.productType,
      baseUnitPublicId: d.baseUnitPublicId,
      purchaseUnitPublicId: d.purchaseUnitPublicId ?? '',
      salesUnitPublicId: d.salesUnitPublicId ?? '',
      taxRatePublicId: d.taxRatePublicId ?? '',
      barcodeBehaviorType: d.barcodeBehaviorType,
      defaultBarcodeType: d.defaultBarcodeType,
      minStockQty: d.minStockQty,
      reorderQty: d.reorderQty,
      trackInventory: d.trackInventory,
      allowNegativeStock: d.allowNegativeStock,
      hasExpiry: d.hasExpiry,
      hasBatch: d.hasBatch,
      hasSerial: d.hasSerial,
      isVariantProduct: d.isVariantProduct,
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    this.serverLogoUrl.set(d.logoUrl);
    this.pendingLogoFile.set(null);
    this.revokeLogoPreview();
    this.logoPreviewUrl.set(null);
    this.emitLogoPreview();
    this.detailLoaded.emit(d);
  }

  resolvedLogoSrc(): string | null {
    const local = this.logoPreviewUrl();
    if (local) {
      return local;
    }
    return productLogoSrc(this.serverLogoUrl());
  }

  optionLabel(ar: string, en: string): string {
    return bilingualLabel(ar, en, this.lang());
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }
    if (!file.type.startsWith('image/')) {
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      return;
    }
    this.pendingLogoFile.set(file);
    this.revokeLogoPreview();
    this.logoObjectUrl = URL.createObjectURL(file);
    this.logoPreviewUrl.set(this.logoObjectUrl);
    this.emitLogoPreview();
  }

  /** Called by parent on Save */
  trySave(): void {
    if (!this.canSave()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const payload = {
      sku: raw.sku.trim() || null,
      barcode: raw.barcode.trim() || null,
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      categoryPublicId: raw.categoryPublicId,
      brandPublicId: raw.brandPublicId || null,
      baseUnitPublicId: raw.baseUnitPublicId,
      purchaseUnitPublicId: raw.purchaseUnitPublicId || null,
      salesUnitPublicId: raw.salesUnitPublicId || null,
      taxRatePublicId: raw.taxRatePublicId || null,
      productType: Number(raw.productType) as ProductTypeValue,
      trackInventory: raw.trackInventory,
      allowNegativeStock: raw.allowNegativeStock,
      hasExpiry: raw.hasExpiry,
      hasBatch: raw.hasBatch,
      hasSerial: raw.hasSerial,
      isVariantProduct: raw.isVariantProduct,
      barcodeBehaviorType: Number(raw.barcodeBehaviorType) as ProductBarcodeKindValue,
      defaultBarcodeType: Number(raw.defaultBarcodeType) as BarcodeTypeValue,
      minStockQty: Number(raw.minStockQty) || 0,
      reorderQty: Number(raw.reorderQty) || 0,
      logoImage: this.pendingLogoFile(),
    };

    if (this.isCreate()) {
      this.productsApi
        .create(payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (id) => this.created.emit(id),
          error: (err) => this.saveFailed.emit(ProductBasicTabComponent.resolveError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      return;
    }
    this.productsApi
      .update(pid, {
        ...payload,
        code: raw.code.trim(),
        isActive: raw.isActive,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.saved.emit(),
        error: (err) => this.saveFailed.emit(ProductBasicTabComponent.resolveError(err, this.i18n)),
      });
  }

  static resolveError(err: unknown, i18n: I18nService): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse) {
      if (err.status === 403) {
        return i18n.translate('productForm.errorForbidden');
      }
      return i18n.translate('login.errors.network');
    }
    return i18n.translate('login.errors.generic');
  }

  private loadLookups(): void {
    this.unitsApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.units.set(items),
    });
    this.brandsApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.brands.set(items),
    });
    this.categoriesApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.categories.set(items),
    });
    this.taxRatesApi.lookup(false).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.taxRates.set(items),
    });
  }

  private emitLogoPreview(): void {
    this.logoPreviewChange.emit(this.resolvedLogoSrc());
  }

  private revokeLogoPreview(): void {
    if (this.logoObjectUrl) {
      URL.revokeObjectURL(this.logoObjectUrl);
      this.logoObjectUrl = null;
    }
  }
}
