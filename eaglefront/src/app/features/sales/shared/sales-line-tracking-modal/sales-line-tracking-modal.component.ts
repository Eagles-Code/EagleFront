import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, forkJoin, map, of } from 'rxjs';
import { FormFieldComponent } from '../../../../core/forms/form-field.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { InventoryBatchesService } from '../../../../core/inventory/inventory-batches.service';
import type { InventoryBatchListItemDto } from '../../../../core/inventory/inventory-batch.model';
import { InventorySerialStatus } from '../../../../core/inventory/inventory-serial.model';
import { InventorySerialsService } from '../../../../core/inventory/inventory-serials.service';
import type {
  SalesLineTrackingProductInfo,
  SalesLineTrackingResult,
} from '../../../../core/sales/sales-pos.model';

@Component({
  selector: 'app-sales-line-tracking-modal',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldComponent],
  templateUrl: './sales-line-tracking-modal.component.html',
  styleUrl: './sales-line-tracking-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesLineTrackingModalComponent {
  readonly open = input(true);
  readonly product = input.required<SalesLineTrackingProductInfo>();
  readonly warehousePublicId = input.required<string>();
  readonly qty = input.required<number>();
  readonly initialSerialNumbers = input<string[]>([]);
  readonly initialBatchPublicId = input<string | null>(null);
  /** Serial numbers already used on other invoice/POS lines (case-insensitive). */
  readonly reservedSerialNumbers = input<string[]>([]);

  readonly cancelled = output<void>();
  readonly confirmed = output<SalesLineTrackingResult>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly batchesApi = inject(InventoryBatchesService);
  private readonly serialsApi = inject(InventorySerialsService);

  protected readonly batchesLoading = signal(false);
  protected readonly batches = signal<InventoryBatchListItemDto[]>([]);
  protected readonly showFieldErrors = signal(false);
  protected readonly validating = signal(false);
  protected readonly formError = signal<string | null>(null);

  protected readonly needsBatch = computed(() => this.product().hasBatch);
  protected readonly needsSerial = computed(() => this.product().hasSerial);
  protected readonly serialCount = computed(() => Math.max(1, Math.floor(this.qty())));

  protected readonly form = this.fb.nonNullable.group({
    batchPublicId: [''],
    serialNumbers: this.fb.nonNullable.array<string>([]),
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const count = this.serialCount();
      const initial = this.initialSerialNumbers();
      const arr = this.form.controls.serialNumbers;
      while (arr.length < count) {
        arr.push(this.fb.nonNullable.control('', Validators.required));
      }
      while (arr.length > count) {
        arr.removeAt(arr.length - 1);
      }
      for (let i = 0; i < arr.length; i++) {
        arr.at(i).setValue(initial[i] ?? '', { emitEvent: false });
      }
      const batchId = this.initialBatchPublicId();
      this.form.controls.batchPublicId.setValue(batchId?.trim() ?? '', { emitEvent: false });
      this.showFieldErrors.set(false);
      this.formError.set(null);
    });

    effect(() => {
      const product = this.product();
      const warehouseId = this.warehousePublicId();
      if (!product.hasBatch || !warehouseId?.trim()) {
        this.batches.set([]);
        return;
      }
      this.batchesLoading.set(true);
      const initialBatch = this.initialBatchPublicId()?.trim() ?? '';
      forkJoin({
        list: this.batchesApi
          .listPaged({
            pageNumber: 1,
            pageSize: 50,
            warehousePublicId: warehouseId,
            productPublicId: product.publicId,
            includeInactive: false,
          })
          .pipe(
            catchError(() =>
              of({
                items: [] as InventoryBatchListItemDto[],
                totalCount: 0,
                pageNumber: 1,
                pageSize: 50,
                totalPages: 0,
              }),
            ),
          ),
        fefo: this.batchesApi
          .recommendFefo({
            warehousePublicId: warehouseId,
            productPublicId: product.publicId,
            requiredQty: this.qty(),
          })
          .pipe(catchError(() => of(null))),
      })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: ({ list, fefo }) => {
            const items = list.items.filter((b) => b.qtyOnHand > 0);
            this.batches.set(items);
            if (!initialBatch && fefo?.batchPublicId) {
              this.form.controls.batchPublicId.setValue(fefo.batchPublicId, { emitEvent: false });
            }
            this.batchesLoading.set(false);
          },
          error: () => this.batchesLoading.set(false),
        });
    });
  }

  protected productLabel(): string {
    const p = this.product();
    return this.i18n.lang() === 'en' ? p.nameEn || p.nameAr : p.nameAr || p.nameEn;
  }

  protected batchLabel(row: InventoryBatchListItemDto): string {
    const parts = [row.batchNo];
    if (this.product().hasExpiry && row.expiryDate) {
      parts.push(row.expiryDate.slice(0, 10));
    }
    parts.push(String(row.qtyOnHand));
    return parts.join(' · ');
  }

  protected dismiss(): void {
    this.cancelled.emit();
  }

  protected confirm(): void {
    this.showFieldErrors.set(true);
    this.formError.set(null);
    const p = this.product();
    if (p.hasBatch && !this.form.controls.batchPublicId.value.trim()) {
      this.form.controls.batchPublicId.setErrors({ required: true });
      return;
    }

    const serialNumbers = p.hasSerial
      ? this.form.controls.serialNumbers.controls.map((c) => c.value.trim()).filter(Boolean)
      : [];

    if (p.hasSerial) {
      let invalid = false;
      for (const ctrl of this.form.controls.serialNumbers.controls) {
        if (!ctrl.value.trim()) {
          ctrl.setErrors({ required: true });
          invalid = true;
        }
      }
      if (invalid) return;

      const seen = new Set<string>();
      for (const ctrl of this.form.controls.serialNumbers.controls) {
        const key = ctrl.value.trim().toLowerCase();
        if (seen.has(key)) {
          ctrl.setErrors({ duplicate: true });
          invalid = true;
        } else {
          seen.add(key);
        }
      }
      const reserved = new Set(
        this.reservedSerialNumbers()
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean),
      );
      for (const ctrl of this.form.controls.serialNumbers.controls) {
        const key = ctrl.value.trim().toLowerCase();
        if (reserved.has(key)) {
          ctrl.setErrors({ duplicate: true });
          invalid = true;
        }
      }
      if (invalid) {
        return;
      }
    }

    if (!p.hasSerial) {
      this.emitConfirmed(serialNumbers);
      return;
    }

    this.validating.set(true);
    forkJoin(
      serialNumbers.map((serialNo) =>
        this.verifySerialInWarehouse(serialNo, p.publicId).pipe(
          map((ok) => ({ serialNo, ok })),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (results) => {
          this.validating.set(false);
          let invalid = false;
          for (const { serialNo, ok } of results) {
            if (ok) continue;
            const ctrl = this.form.controls.serialNumbers.controls.find(
              (c) => c.value.trim().toLowerCase() === serialNo.toLowerCase(),
            );
            if (ctrl) {
              ctrl.setErrors({ warehouse: true });
              invalid = true;
            }
          }
          if (invalid) {
            return;
          }
          this.emitConfirmed(serialNumbers);
        },
        error: () => {
          this.validating.set(false);
          this.formError.set(this.i18n.translate('salesPos.trackingModal.serialInvalid'));
        },
      });
  }

  private emitConfirmed(serialNumbers: string[]): void {
    const p = this.product();
    this.confirmed.emit({
      batchPublicId: p.hasBatch ? this.form.controls.batchPublicId.value.trim() || null : null,
      batchNo: p.hasBatch
        ? this.batches().find((b) => b.publicId === this.form.controls.batchPublicId.value.trim())?.batchNo ??
          null
        : null,
      serialNumbers,
    });
  }

  private verifySerialInWarehouse(serialNo: string, productPublicId: string) {
    const wh = this.warehousePublicId().trim();
    const sn = serialNo.trim();
    if (!wh || !sn) {
      return of(false);
    }
    return this.serialsApi
      .listPaged({
        pageNumber: 1,
        pageSize: 10,
        warehousePublicId: wh,
        productPublicId,
        serialNo: sn,
        status: InventorySerialStatus.InStock,
      })
      .pipe(
        map((page) =>
          (page.items ?? []).some((row) => row.serialNo.trim().toLowerCase() === sn.toLowerCase()),
        ),
        catchError(() => of(false)),
      );
  }
}

export type SalesLineTrackingProductInput = SalesLineTrackingProductInfo;
export type SalesLineTrackingConfirm = SalesLineTrackingResult;
