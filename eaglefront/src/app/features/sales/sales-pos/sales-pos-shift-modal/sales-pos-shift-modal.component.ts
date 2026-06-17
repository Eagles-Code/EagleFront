import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { SafesLookupService } from '../../../../core/treasury/safes-lookup.service';
import type { SafeLedgerLookupDto } from '../../../../core/models/ledger-dimension.model';
import type { WarehouseListItemDto } from '../../../../core/models/warehouse.model';
import type { OpenPosShiftPayload } from '../../../../core/sales/sales-pos.model';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';

@Component({
  selector: 'app-sales-pos-shift-modal',
  imports: [ReactiveFormsModule, TranslatePipe, DecimalPipe, FormFieldFooterComponent],
  templateUrl: './sales-pos-shift-modal.component.html',
  styleUrl: './sales-pos-shift-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesPosShiftModalComponent {
  readonly branchPublicId = input.required<string>();
  readonly busy = input(false);

  readonly cancelled = output<void>();
  readonly confirmed = output<OpenPosShiftPayload>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly safesApi = inject(SafesLookupService);
  private readonly warehousesApi = inject(WarehousesService);

  protected readonly safesLoading = signal(false);
  protected readonly safes = signal<SafeLedgerLookupDto[]>([]);
  protected readonly warehousesLoading = signal(false);
  protected readonly warehouses = signal<WarehouseListItemDto[]>([]);
  protected readonly showFieldErrors = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    safePublicId: ['', Validators.required],
    warehousePublicId: ['', Validators.required],
    openingBalance: [0, [Validators.required, Validators.min(0)]],
  });

  constructor() {
    effect(() => {
      const branchId = this.branchPublicId();
      if (!branchId?.trim()) {
        this.safes.set([]);
        this.warehouses.set([]);
        return;
      }
      this.safesLoading.set(true);
      this.safesApi
        .lookup(branchId)
        .pipe(
          catchError(() => of([] as SafeLedgerLookupDto[])),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (items) => {
            this.safes.set(items);
            this.safesLoading.set(false);
          },
          error: () => this.safesLoading.set(false),
        });

      this.warehousesLoading.set(true);
      this.warehousesApi
        .listPaged({ pageNumber: 1, pageSize: 100, includeInactive: false })
        .pipe(
          catchError(() => of({ items: [] as WarehouseListItemDto[], totalCount: 0, pageNumber: 1, pageSize: 100 })),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: (res) => {
            const items = res.items.filter((w) => w.branchPublicId === branchId);
            this.warehouses.set(items);
            const defaultWh = items.find((w) => w.isDefault) ?? items[0];
            if (defaultWh && !this.form.controls.warehousePublicId.value) {
              this.form.controls.warehousePublicId.setValue(defaultWh.publicId);
            }
            this.warehousesLoading.set(false);
          },
          error: () => this.warehousesLoading.set(false),
        });
    });
  }

  protected safeLabel(row: SafeLedgerLookupDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected warehouseLabel(row: WarehouseListItemDto): string {
    const name = this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
    return `${row.code} — ${name}`;
  }

  protected dismiss(): void {
    this.cancelled.emit();
  }

  protected confirm(): void {
    this.showFieldErrors.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.confirmed.emit({
      branchPublicId: this.branchPublicId(),
      safePublicId: this.form.controls.safePublicId.value.trim(),
      warehousePublicId: this.form.controls.warehousePublicId.value.trim(),
      openingBalance: this.form.controls.openingBalance.value,
    });
  }
}
