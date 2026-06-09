import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../../core/forms/reveal-form-validation.util';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type {
  ProductPricingResultDto,
  ProductUnitConversionDetailDto,
  ProductUnitPriceDetailDto,
} from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import { formatPriceForInput, parsePriceInput } from '../../../../core/products/product-pricing.util';
import { ProductsService } from '../../../../core/products/products.service';
import { UnitsService } from '../../../../core/units/units.service';
import { bilingualLabel, resolveProductFormApiError } from '../../product.util';
import { bindProductTabLoad } from './product-tab-load.util';

@Component({
  selector: 'app-product-unit-prices-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './product-unit-prices-tab.component.html',
  styleUrls: ['../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductUnitPricesTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();
  readonly baseUnitPublicId = input<string | null>(null);
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly rows = signal<ProductUnitPriceDetailDto[]>([]);
  protected readonly conversions = signal<ProductUnitConversionDetailDto[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly preview = signal<ProductPricingResultDto | null>(null);
  protected readonly lang = this.i18n.lang;
  protected readonly showFieldErrors = signal(false);

  protected readonly addForm = this.fb.nonNullable.group({
    unitPublicId: ['', Validators.required],
    purchasePrice: [''],
    salePrice: [''],
  });

  protected readonly previewUnitPublicId = signal('');

  constructor() {
    bindProductTabLoad(() => this.productPublicId(), () => this.load());
    this.unitsApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.units.set(items),
    });
  }

  load(): void {
    const pid = this.productPublicId();
    this.loading.set(true);
    this.productsApi
      .listUnitPrices(pid)
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (items) => this.rows.set(items),
        error: (err) => {
          this.rows.set([]);
          this.saveFailed.emit(resolveProductFormApiError(err, this.i18n));
        },
      });
    this.productsApi.listUnitConversions(pid).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.conversions.set(items),
      error: () => this.conversions.set([]),
    });
  }

  trySave(): void {
    if (!this.canSave()) {
      this.saveFailed.emit(this.i18n.translate('productForm.errorForbidden'));
      return;
    }
    const unitId = this.addForm.controls.unitPublicId.value.trim();
    if (!unitId) {
      this.saved.emit();
      return;
    }
    if (this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      return;
    }
    this.upsertFromForm();
  }

  protected unitOptionLabel(unitPublicId: string): string {
    const row = this.rows().find((r) => r.unitPublicId === unitPublicId);
    if (row) {
      return bilingualLabel(row.unitNameAr ?? '', row.unitNameEn ?? '', this.lang()) || row.unitCode || unitPublicId;
    }
    const u = this.units().find((x) => x.publicId === unitPublicId);
    if (u) {
      return bilingualLabel(u.nameAr, u.nameEn, this.lang()) || u.code;
    }
    return unitPublicId;
  }

  protected priceDisplay(value: number | null): string {
    if (value === null || value === undefined) {
      return '—';
    }
    return formatPriceForInput(value);
  }

  protected selectableUnits(): UnitLookupItem[] {
    const base = this.baseUnitPublicId()?.trim();
    const used = new Set(this.rows().map((r) => r.unitPublicId));
    return this.units().filter((u) => {
      if (base && u.publicId === base) {
        return false;
      }
      return !used.has(u.publicId);
    });
  }

  protected previewUnits(): UnitLookupItem[] {
    const base = this.baseUnitPublicId()?.trim();
    const ids = new Set<string>();
    for (const c of this.conversions()) {
      if (c.fromUnitPublicId) {
        ids.add(c.fromUnitPublicId);
      }
      if (c.toUnitPublicId) {
        ids.add(c.toUnitPublicId);
      }
    }
    for (const r of this.rows()) {
      ids.add(r.unitPublicId);
    }
    if (base) {
      ids.add(base);
    }
    return this.units().filter((u) => ids.has(u.publicId));
  }

  protected upsertFromForm(): void {
    if (!this.canSave() || this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      if (this.addForm.invalid) {
        this.showFieldErrors.set(true);
      }
      return;
    }
    const raw = this.addForm.getRawValue();
    this.persistUnitPrice(raw.unitPublicId, raw.purchasePrice, raw.salePrice, true);
  }

  protected deleteRow(row: ProductUnitPriceDetailDto): void {
    if (!this.canSave()) {
      return;
    }
    if (!confirm(this.i18n.translate('productForm.confirmDeleteUnitPrice'))) {
      return;
    }
    this.saving.set(true);
    this.productsApi
      .deleteUnitPrice(this.productPublicId(), row.unitPublicId)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.load();
          this.saved.emit();
        },
        error: (err) => this.saveFailed.emit(resolveProductFormApiError(err, this.i18n)),
      });
  }

  protected loadPreview(): void {
    const unitId = this.previewUnitPublicId().trim();
    if (!unitId) {
      this.preview.set(null);
      return;
    }
    this.previewLoading.set(true);
    this.productsApi
      .getPricing(this.productPublicId(), unitId)
      .pipe(finalize(() => this.previewLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => this.preview.set(p),
        error: () => this.preview.set(null),
      });
  }

  protected onPreviewUnitChange(unitPublicId: string): void {
    this.previewUnitPublicId.set(unitPublicId);
    this.loadPreview();
  }

  private persistUnitPrice(
    unitPublicId: string,
    purchaseRaw: string,
    saleRaw: string,
    resetForm: boolean,
  ): void {
    this.saving.set(true);
    this.productsApi
      .upsertUnitPrice(this.productPublicId(), {
        unitPublicId,
        purchasePrice: parsePriceInput(purchaseRaw),
        salePrice: parsePriceInput(saleRaw),
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (resetForm) {
            this.showFieldErrors.set(false);
            this.addForm.reset({ unitPublicId: '', purchasePrice: '', salePrice: '' });
          }
          this.load();
          this.saved.emit();
        },
        error: (err) => this.saveFailed.emit(resolveProductFormApiError(err, this.i18n)),
      });
  }
}
