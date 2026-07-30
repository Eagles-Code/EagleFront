import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  type OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BrandsService } from '../../../../core/brands/brands.service';
import { CategoriesService } from '../../../../core/categories/categories.service';
import { CurrencyLookupService } from '../../../../core/currencies/currency-lookup.service';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { arabicLeadingNameValidators, englishNameValidators } from '../../../../core/forms/locale-text.validators';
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
import type { CodeLookupItem } from '../../../../core/models/code-lookup.model';
import type { TaxRateLookupDto } from '../../../../core/models/tax-rate.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import { ProductsService } from '../../../../core/products/products.service';
import { TaxRatesService } from '../../../../core/tax-rates/tax-rates.service';
import { UnitsService } from '../../../../core/units/units.service';
import {
  mergeProductCurrencyLookup,
  parsePriceValue,
  requiredNonNegativePriceValidator,
} from '../../../../core/products/product-pricing.util';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import { ReportCurrencyService } from '../../../accounting-reports/report-currency.service';
import { bilingualLabel, productLogoSrc, resolveProductFormApiError } from '../../product.util';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

@Component({
  selector: 'app-product-basic-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './product-basic-tab.component.html',
  styleUrls: ['./product-basic-tab.component.scss', '../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductBasicTabComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  private readonly brandsApi = inject(BrandsService);
  private readonly categoriesApi = inject(CategoriesService);
  private readonly taxRatesApi = inject(TaxRatesService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly reportCurrency = inject(ReportCurrencyService);
  protected readonly i18n = inject(I18nService);

  readonly isCreate = input.required<boolean>();
  readonly publicId = input<string | null>(null);
  readonly detail = input<ProductDetailDto | null>(null);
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
  protected readonly currencies = signal<CodeLookupItem[]>([]);
  protected readonly pendingLogoFile = signal<File | null>(null);
  protected readonly logoPreviewUrl = signal<string | null>(null);
  protected readonly serverLogoUrl = signal<string | null>(null);

  private logoObjectUrl: string | null = null;
  private detailCurrencyPublicId: string | null = null;

  /** After failed Save, show inline errors under fields. */
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicLeadingNameValidators()],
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
    currencyPublicId: ['', Validators.required],
    purchasePrice: [0, [requiredNonNegativePriceValidator()]],
    salePrice: [0, [requiredNonNegativePriceValidator()]],
  });

  constructor() {
    this.loadLookups();
    this.form.controls.isActive.disable({ emitEvent: false });
    // React to later detail changes (e.g. after a save reload while mounted).
    effect(() => {
      const d = this.detail();
      if (!d || this.isCreate()) {
        return;
      }
      untracked(() => this.applyDetailToForm(d));
    });
  }

  ngOnInit(): void {
    // @switch destroys/recreates this tab on every tab change. ngOnInit runs
    // after inputs are bound, so patch the freshly created form right away.
    const d = this.detail();
    // eslint-disable-next-line no-console
    console.log('[ProductBasicTab] ngOnInit', { isCreate: this.isCreate(), hasDetail: !!d, nameAr: d?.nameAr });
    if (d && !this.isCreate()) {
      this.applyDetailToForm(d);
    }
  }

  /** Patches form controls and local preview state from the loaded product. */
  private applyDetailToForm(d: ProductDetailDto): void {
    // eslint-disable-next-line no-console
    console.log('[ProductBasicTab] applyDetailToForm', { nameAr: d.nameAr, nameEn: d.nameEn });
    this.form.controls.isActive.enable({ emitEvent: false });
    const currencyId = normalizeGuidString(d.currencyPublicId) || d.currencyPublicId?.trim() || '';
    this.detailCurrencyPublicId = currencyId || null;
    this.currencies.update((list) => mergeProductCurrencyLookup(list, currencyId));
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
      currencyPublicId: currencyId,
      purchasePrice: d.purchasePrice,
      salePrice: d.salePrice,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
    this.serverLogoUrl.set(d.logoUrl);
    this.pendingLogoFile.set(null);
    this.revokeLogoPreview();
    this.logoPreviewUrl.set(null);
    this.cdr.markForCheck();
  }

  patchFromDetail(d: ProductDetailDto): void {
    this.applyDetailToForm(d);
    this.emitLogoPreview();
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

  /** Exposes current barcode behavior for sibling tabs before detail reload completes. */
  currentBarcodeBehaviorType(): ProductBarcodeKindValue {
    const raw = this.form.controls.barcodeBehaviorType.value;
    const n = typeof raw === 'number' ? raw : Number(raw);
    return Number.isFinite(n) ? (n as ProductBarcodeKindValue) : ProductBarcodeKind.NormalScan;
  }

  /** Called by parent on Save */
  trySave(): void {
    if (!this.canSave()) {
      this.saveFailed.emit(this.i18n.translate('productForm.errorForbidden'));
      return;
    }
    this.normalizePricingControls();
    if (this.form.invalid) {
      this.revealFieldValidationErrors();
      this.saveFailed.emit('');
      return;
    }
    this.showFieldErrors.set(false);
    const raw = this.form.getRawValue();
    const purchasePrice = parsePriceValue(raw.purchasePrice) ?? 0;
    const salePrice = parsePriceValue(raw.salePrice) ?? 0;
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
      currencyPublicId: normalizeGuidString(raw.currencyPublicId) || raw.currencyPublicId,
      purchasePrice,
      salePrice,
    };

    if (this.isCreate()) {
      this.productsApi
        .create(payload)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (id) => this.created.emit(id),
          error: (err) => this.saveFailed.emit(resolveProductFormApiError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saveFailed.emit(this.i18n.translate('productForm.loadTabFailed'));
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
        error: (err) => this.saveFailed.emit(resolveProductFormApiError(err, this.i18n)),
      });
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
    this.reportCurrency
      .ensureContext()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.currencyLookup.getLookup().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: (items) => {
              const merged = mergeProductCurrencyLookup(
                items,
                this.detailCurrencyPublicId ?? this.form.controls.currencyPublicId.value,
              );
              this.currencies.set(merged);
              const current = normalizeGuidString(this.form.controls.currencyPublicId.value);
              if (current) {
                this.form.controls.currencyPublicId.setValue(current, { emitEvent: false });
              } else if (this.isCreate()) {
                const code = this.reportCurrency.defaultCurrencyCode();
                const match = code ? merged.find((c) => c.code === code) : undefined;
                if (match) {
                  this.form.controls.currencyPublicId.setValue(
                    normalizeGuidString(match.publicId) || match.publicId,
                  );
                }
              }
            },
          });
        },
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

  /** Coerce number inputs (often `""` or string) before validation/save. */
  private revealFieldValidationErrors(): void {
    this.showFieldErrors.set(true);
    this.form.markAllAsTouched();
    for (const control of Object.values(this.form.controls)) {
      if (control.invalid) {
        control.markAsDirty();
        control.updateValueAndValidity({ emitEvent: true });
      }
    }
    this.cdr.markForCheck();
  }

  private normalizePricingControls(): void {
    const purchase = parsePriceValue(this.form.controls.purchasePrice.value);
    if (purchase !== null) {
      this.form.controls.purchasePrice.setValue(purchase, { emitEvent: false });
    }
    const sale = parsePriceValue(this.form.controls.salePrice.value);
    if (sale !== null) {
      this.form.controls.salePrice.setValue(sale, { emitEvent: false });
    }
    const currency = normalizeGuidString(this.form.controls.currencyPublicId.value);
    if (currency) {
      this.form.controls.currencyPublicId.setValue(currency, { emitEvent: false });
    }
    this.form.controls.purchasePrice.updateValueAndValidity({ emitEvent: false });
    this.form.controls.salePrice.updateValueAndValidity({ emitEvent: false });
    this.form.controls.currencyPublicId.updateValueAndValidity({ emitEvent: false });
  }
}
