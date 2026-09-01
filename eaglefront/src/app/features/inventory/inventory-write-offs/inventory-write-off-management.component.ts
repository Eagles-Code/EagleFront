import { ToastService } from '../../../core/ui/toast.service';
import { DatePipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { FormFieldComponent } from '../../../core/forms/form-field.component';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  InventoryWriteOffType,
  type InventoryWriteOffListItemDto,
} from '../../../core/inventory/inventory-write-off.model';
import { InventoryWriteOffsService } from '../../../core/inventory/inventory-write-offs.service';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';

@Component({
  selector: 'app-inventory-write-off-management',
  imports: [
    FormsModule, ReactiveFormsModule, TranslatePipe, FormFieldComponent, DatePipe,
    AppDateInputComponent,
  ],
  templateUrl: './inventory-write-off-management.component.html',
  styleUrl: './inventory-write-off-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryWriteOffManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(InventoryWriteOffsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly productsApi = inject(ProductsService);
  protected readonly i18n = inject(I18nService);

  protected readonly rows = signal<InventoryWriteOffListItemDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly WriteOffType = InventoryWriteOffType;
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly form = this.fb.nonNullable.group({
    warehousePublicId: ['', Validators.required],
    productPublicId: ['', Validators.required],
    unitPublicId: ['', Validators.required],
    batchPublicId: [''],
    writeOffType: [InventoryWriteOffType.Damage as number, Validators.required],
    quantity: [1, [Validators.required, Validators.min(0.0001)]],
    writeOffDate: [new Date().toISOString().slice(0, 10), Validators.required],
    reason: [''],
  });

  protected readonly warehouses = signal<
    { publicId: string; code: string; nameAr: string; nameEn: string }[]
  >([]);
  protected readonly products = signal<
    { publicId: string; code: string; nameAr: string; nameEn: string; baseUnitPublicId: string | null }[]
  >([]);

  constructor() {
    this.reload();
    this.warehousesApi
      .listPaged({ pageNumber: 1, pageSize: 100 })
      .pipe(
        catchError(() =>
          of({
            items: [],
            totalCount: 0,
            pageNumber: 1,
            pageSize: 100,
            totalPages: 0,
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) =>
          this.warehouses.set(
            res.items.map((w) => ({
              publicId: w.publicId,
              code: w.code,
              nameAr: w.nameAr,
              nameEn: w.nameEn,
            })),
          ),
      });
    this.productsApi
      .listPaged({ pageNumber: 1, pageSize: 100 })
      .pipe(
        catchError(() =>
          of({
            items: [],
            totalCount: 0,
            pageNumber: 1,
            pageSize: 100,
            totalPages: 0,
          }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) =>
          this.products.set(
            res.items.map((p) => ({
              publicId: p.publicId,
              code: p.code,
              nameAr: p.nameAr,
              nameEn: p.nameEn,
              baseUnitPublicId: p.baseUnitPublicId,
            })),
          ),
      });
  }

  protected optionLabel(row: { code: string; nameAr: string; nameEn: string }): string {
    const name =
      this.i18n.lang() === 'en'
        ? row.nameEn?.trim() || row.nameAr?.trim()
        : row.nameAr?.trim() || row.nameEn?.trim();
    return name || row.code;
  }

  protected reload(): void {
    this.loading.set(true);
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    this.api
      .list({ fromUtc, toUtc })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.rows.set(rows);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('Failed to load write-offs');
          this.loading.set(false);
        },
      });
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.reload();
  }

  protected create(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const product = this.products().find((p) => p.publicId === raw.productPublicId);
    const unitPublicId = raw.unitPublicId || product?.baseUnitPublicId || '';
    if (!unitPublicId) {
      this.error.set('Unit is required');
      return;
    }
    this.saving.set(true);
    this.api
      .create({
        warehousePublicId: raw.warehousePublicId,
        productPublicId: raw.productPublicId,
        batchPublicId: raw.batchPublicId || null,
        writeOffType: Number(raw.writeOffType) as 11 | 12,
        quantity: raw.quantity,
        unitPublicId,
        writeOffDate: new Date(raw.writeOffDate).toISOString(),
        reason: raw.reason || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (publicId) => {
          this.api.post(publicId).subscribe({
            next: () => {
              this.saving.set(false);
              this.form.reset({
                warehousePublicId: '',
                productPublicId: '',
                unitPublicId: '',
                batchPublicId: '',
                writeOffType: InventoryWriteOffType.Damage,
                quantity: 1,
                writeOffDate: new Date().toISOString().slice(0, 10),
                reason: '',
              });
              this.reload();
            },
            error: () => {
              this.saving.set(false);
              this.error.set('Created but post failed — post from list if available');
              this.reload();
            },
          });
        },
        error: () => {
          this.saving.set(false);
          this.error.set('Create failed');
        },
      });
  }

  protected postDraft(publicId: string): void {
    this.api
      .post(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.reload(),
        error: () => this.error.set('Post failed'),
      });
  }

  protected onProductChange(): void {
    const pid = this.form.controls.productPublicId.value;
    const product = this.products().find((p) => p.publicId === pid);
    if (product?.baseUnitPublicId) {
      this.form.controls.unitPublicId.setValue(product.baseUnitPublicId);
    }
  }

  protected typeLabel(type: number): string {
    return type === InventoryWriteOffType.Expiry ? 'Expiry' : 'Damage';
  }
}
