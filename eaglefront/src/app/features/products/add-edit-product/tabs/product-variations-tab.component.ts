import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { revealFormValidationErrors } from '../../../../core/forms/reveal-form-validation.util';
import { arabicNameValidators, englishNameValidators } from '../../../../core/forms/locale-text.validators';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { ProductVariantDetailDto } from '../../../../core/models/product.model';
import { ProductsService } from '../../../../core/products/products.service';
import { bindProductTabLoad } from './product-tab-load.util';

@Component({
  selector: 'app-product-variations-tab',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './product-variations-tab.component.html',
  styleUrls: ['../product-form.shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductVariationsTabComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly productsApi = inject(ProductsService);
  protected readonly i18n = inject(I18nService);

  readonly productPublicId = input.required<string>();
  readonly isVariantProduct = input(false);
  readonly canSave = input(true);

  readonly saved = output<void>();
  readonly saveFailed = output<string>();

  protected readonly rows = signal<ProductVariantDetailDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly adding = signal(false);
  protected readonly showFieldErrors = signal(false);

  constructor() {
    bindProductTabLoad(() => this.productPublicId(), () => this.load());
  }

  protected readonly addForm = this.fb.nonNullable.group({
    code: ['', Validators.required],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    barcode: [''],
    sku: [''],
    size: [''],
    color: [''],
  });

  load(): void {
    this.loading.set(true);
    this.productsApi
      .listVariants(this.productPublicId(), { pageNumber: 1, pageSize: 100, includeInactive: true })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.rows.set(r.items),
        error: () => this.rows.set([]),
      });
  }

  trySave(): void {
    if (!this.canSave()) {
      return;
    }
    if (!this.isVariantProduct()) {
      this.saveFailed.emit(this.i18n.translate('productForm.isVariantProduct'));
      return;
    }
    if (this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      return;
    }
    this.addVariant();
  }

  addVariant(): void {
    if (!this.canSave() || !this.isVariantProduct() || this.addForm.invalid) {
      revealFormValidationErrors(this.addForm, this.showFieldErrors);
      return;
    }
    const v = this.addForm.getRawValue();
    this.adding.set(true);
    this.productsApi
      .createVariant(this.productPublicId(), {
        code: v.code.trim(),
        nameAr: v.nameAr.trim(),
        nameEn: v.nameEn.trim(),
        barcode: v.barcode.trim() || null,
        sku: v.sku.trim() || null,
        size: v.size.trim() || null,
        color: v.color.trim() || null,
      })
      .pipe(finalize(() => this.adding.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.showFieldErrors.set(false);
          this.addForm.reset({ code: '', nameAr: '', nameEn: '', barcode: '', sku: '', size: '', color: '' });
          this.load();
          this.saved.emit();
        },
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  deleteRow(row: ProductVariantDetailDto): void {
    if (!this.canSave() || !globalThis.confirm?.(this.i18n.translate('productForm.confirmDeleteVariant'))) {
      return;
    }
    this.productsApi
      .deleteVariant(this.productPublicId(), row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.saveFailed.emit(this.resolveError(err)),
      });
  }

  specs(row: ProductVariantDetailDto): string {
    const parts: string[] = [];
    if (row.size) {
      parts.push(`${this.i18n.translate('productForm.variantSize')}: ${row.size}`);
    }
    if (row.color) {
      parts.push(`${this.i18n.translate('productForm.variantColor')}: ${row.color}`);
    }
    return parts.join(' · ') || '—';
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
