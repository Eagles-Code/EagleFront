import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../../core/forms/reveal-form-validation.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  BarcodeType,
  BarcodeValueSource,
  ProductBarcodeKind,
  type BarcodeTypeValue,
  type BarcodeValueSourceValue,
  type ProductBarcodeDetailDto,
  type ProductBarcodeKindValue,
} from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import { ProductsService } from '../../../../core/products/products.service';
import { UnitsService } from '../../../../core/units/units.service';
import { bilingualLabel } from '../../product.util';
import { bindProductTabLoad } from './product-tab-load.util';

@Component({
  selector: 'app-product-barcodes-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './product-barcodes-tab.component.html',
  styleUrls: ['../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductBarcodesTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();
  readonly barcodeBehaviorType = input<ProductBarcodeKindValue>(ProductBarcodeKind.NormalScan);
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly rows = signal<ProductBarcodeDetailDto[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly adding = signal(false);
  protected readonly BarcodeType = BarcodeType;
  protected readonly BarcodeValueSource = BarcodeValueSource;
  protected readonly lang = this.i18n.lang;

  protected readonly showFieldErrors = signal(false);

  protected readonly addForm = this.fb.nonNullable.group({
    unitPublicId: [''],
    barcode: ['', Validators.required],
    barcodeType: [BarcodeType.Local as BarcodeTypeValue],
    valueSource: [BarcodeValueSource.ProductOnly as BarcodeValueSourceValue],
    isPrimary: [false],
  });

  protected readonly valueSourceOptions = computed(() => ALL_BARCODE_VALUE_SOURCES);

  constructor() {
    bindProductTabLoad(() => this.productPublicId(), () => this.load());
    this.unitsApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.units.set(items),
    });
  }

  load(): void {
    this.applyDefaultValueSource();
    this.loading.set(true);
    this.productsApi
      .listBarcodes(this.productPublicId())
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.rows.set(items),
        error: (err) => {
          this.rows.set([]);
          this.saveFailed.emit(this.resolveError(err));
        },
      });
  }

  valueSourceLabel(source: BarcodeValueSourceValue | null): string {
    const normalized = normalizeBarcodeValueSource(source);
    switch (normalized) {
      case BarcodeValueSource.ProductAndWeight:
        return this.i18n.translate('productForm.barcodeSourceWeight');
      case BarcodeValueSource.ProductAndPrice:
        return this.i18n.translate('productForm.barcodeSourcePrice');
      case BarcodeValueSource.ProductAndQuantity:
        return this.i18n.translate('productForm.barcodeSourceQty');
      case BarcodeValueSource.ProductAndBatch:
        return this.i18n.translate('productForm.barcodeSourceBatch');
      case BarcodeValueSource.ProductOnly:
        return this.i18n.translate('productForm.barcodeSourceProductOnly');
      default:
        return '—';
    }
  }

  unitOption(u: UnitLookupItem): string {
    return bilingualLabel(u.nameAr, u.nameEn, this.lang());
  }

  unitLabel(publicId: string | null): string {
    if (!publicId) {
      return '—';
    }
    const u = this.units().find((x) => x.publicId === publicId);
    return u ? bilingualLabel(u.nameAr, u.nameEn, this.lang()) : '—';
  }

  trySave(): void {
    if (!this.canSave()) {
      this.saveFailed.emit(this.i18n.translate('productForm.errorForbidden'));
      return;
    }
    if (this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      this.saveFailed.emit(this.i18n.translate('productForm.validation.barcodeRequired'));
      return;
    }
    this.addBarcode();
  }

  hasPendingBarcode(): boolean {
    return this.addForm.controls.barcode.value.trim().length > 0;
  }

  trySavePendingIfAny(): boolean {
    if (!this.canSave() || !this.hasPendingBarcode()) {
      return false;
    }
    if (this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      this.saveFailed.emit(this.i18n.translate('productForm.validation.barcodeRequired'));
      return false;
    }
    this.addBarcode();
    return true;
  }

  addBarcode(): void {
    if (!this.canSave() || this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      if (this.addForm.invalid) {
        this.showFieldErrors.set(true);
      }
      if (!this.addForm.controls.barcode.value.trim()) {
        this.saveFailed.emit(this.i18n.translate('productForm.validation.barcodeRequired'));
      }
      return;
    }
    const v = this.addForm.getRawValue();
    this.adding.set(true);
    this.productsApi
      .createBarcode(this.productPublicId(), {
        unitPublicId: v.unitPublicId || null,
        barcode: v.barcode.trim(),
        barcodeType: v.barcodeType,
        valueSource: normalizeBarcodeValueSource(v.valueSource) ?? BarcodeValueSource.ProductOnly,
        isPrimary: v.isPrimary,
      })
      .pipe(finalize(() => this.adding.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.showFieldErrors.set(false);
          this.addForm.reset({
            unitPublicId: '',
            barcode: '',
            barcodeType: BarcodeType.Local,
            valueSource: defaultValueSourceForBarcodeBehavior(this.barcodeBehaviorType()),
            isPrimary: false,
          });
          this.load();
          this.saved.emit();
        },
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  deleteRow(row: ProductBarcodeDetailDto): void {
    if (!this.canSave() || !globalThis.confirm?.(this.i18n.translate('productForm.confirmDeleteBarcode'))) {
      return;
    }
    this.productsApi
      .deleteBarcode(this.productPublicId(), row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  private applyDefaultValueSource(): void {
    const defaultSource = defaultValueSourceForBarcodeBehavior(this.barcodeBehaviorType());
    const current = normalizeBarcodeValueSource(this.addForm.controls.valueSource.value);
    if (
      current === BarcodeValueSource.ProductOnly
      && defaultSource !== BarcodeValueSource.ProductOnly
      && !this.addForm.controls.barcode.value.trim()
    ) {
      this.addForm.controls.valueSource.setValue(defaultSource, { emitEvent: false });
    }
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

const ALL_BARCODE_VALUE_SOURCES: BarcodeValueSourceValue[] = [
  BarcodeValueSource.ProductOnly,
  BarcodeValueSource.ProductAndWeight,
  BarcodeValueSource.ProductAndPrice,
  BarcodeValueSource.ProductAndQuantity,
  BarcodeValueSource.ProductAndBatch,
];

function normalizeBarcodeValueSource(value: unknown): BarcodeValueSourceValue | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) {
    return null;
  }
  return ALL_BARCODE_VALUE_SOURCES.includes(n as BarcodeValueSourceValue)
    ? (n as BarcodeValueSourceValue)
    : null;
}

function defaultValueSourceForBarcodeBehavior(behavior: ProductBarcodeKindValue): BarcodeValueSourceValue {
  switch (behavior) {
    case ProductBarcodeKind.ScaleWeighted:
      return BarcodeValueSource.ProductAndWeight;
    case ProductBarcodeKind.PriceEmbedded:
      return BarcodeValueSource.ProductAndPrice;
    case ProductBarcodeKind.BatchEmbedded:
      return BarcodeValueSource.ProductAndBatch;
    default:
      return BarcodeValueSource.ProductOnly;
  }
}
