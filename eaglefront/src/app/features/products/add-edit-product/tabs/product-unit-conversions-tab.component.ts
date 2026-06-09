import { HttpErrorResponse } from '@angular/common/http';
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../../core/forms/reveal-form-validation.util';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  ProductUnitRelationType,
  type ProductUnitConversionDetailDto,
} from '../../../../core/models/product.model';
import type { UnitLookupItem } from '../../../../core/models/unit.model';
import { ProductsService } from '../../../../core/products/products.service';
import { UnitsService } from '../../../../core/units/units.service';
import { bilingualLabel } from '../../product.util';
import { bindProductTabLoad } from './product-tab-load.util';

@Component({
  selector: 'app-product-unit-conversions-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './product-unit-conversions-tab.component.html',
  styleUrls: ['../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductUnitConversionsTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  private readonly unitsApi = inject(UnitsService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly rows = signal<ProductUnitConversionDetailDto[]>([]);
  protected readonly units = signal<UnitLookupItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly adding = signal(false);
  protected readonly ProductUnitRelationType = ProductUnitRelationType;
  protected readonly lang = this.i18n.lang;
  protected readonly showFieldErrors = signal(false);

  protected readonly addForm = this.fb.nonNullable.group({
    fromUnitPublicId: ['', Validators.required],
    toUnitPublicId: ['', Validators.required],
    factor: [1, [Validators.required, Validators.min(0.0001)]],
    relationType: [ProductUnitRelationType.Base],
  });

  constructor() {
    bindProductTabLoad(() => this.productPublicId(), () => this.load());
    this.unitsApi.lookup({ includeInactive: false }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (items) => this.units.set(items),
    });
  }

  load(): void {
    this.loading.set(true);
    this.productsApi
      .listUnitConversions(this.productPublicId())
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.rows.set(items),
        error: (err) => {
          this.rows.set([]);
          this.saveFailed.emit(this.resolveError(err));
        },
      });
  }

  unitLabel(publicId: string | null | undefined): string {
    if (!publicId) {
      return '—';
    }
    const u = this.units().find((x) => x.publicId === publicId);
    return u ? bilingualLabel(u.nameAr, u.nameEn, this.lang()) : '—';
  }

  unitOption(u: UnitLookupItem): string {
    return bilingualLabel(u.nameAr, u.nameEn, this.lang());
  }

  relationKey(type: number): string {
    if (type === ProductUnitRelationType.Larger) {
      return 'productForm.relationLarger';
    }
    if (type === ProductUnitRelationType.Smaller) {
      return 'productForm.relationSmaller';
    }
    return 'productForm.relationBase';
  }

  trySave(): void {
    if (!this.canSave()) {
      return;
    }
    if (this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      return;
    }
    this.addConversion();
  }

  addConversion(): void {
    if (!this.canSave() || this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      return;
    }
    const v = this.addForm.getRawValue();
    this.adding.set(true);
    this.productsApi
      .createUnitConversion(this.productPublicId(), {
        fromUnitPublicId: v.fromUnitPublicId,
        toUnitPublicId: v.toUnitPublicId,
        factor: Number(v.factor),
        relationType: v.relationType,
      })
      .pipe(finalize(() => this.adding.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.showFieldErrors.set(false);
          this.addForm.reset({
            fromUnitPublicId: '',
            toUnitPublicId: '',
            factor: 1,
            relationType: ProductUnitRelationType.Base,
          });
          this.load();
          this.saved.emit();
        },
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  deleteRow(row: ProductUnitConversionDetailDto): void {
    if (!this.canSave() || !globalThis.confirm?.(this.i18n.translate('productForm.confirmDeleteConversion'))) {
      return;
    }
    this.productsApi
      .deleteUnitConversion(this.productPublicId(), row.publicId)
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
