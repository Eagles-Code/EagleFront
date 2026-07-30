import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {createToastErrorSignal, createTransientMessageSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProductDetailDto } from '../../../core/models/product.model';
import type { WarehouseLookupItem } from '../../../core/models/warehouse.model';
import { resolveProductionOrderErrorKey } from '../../../core/manufacturing/production-order-error.util';
import {
  authHasProductionOrderEditPermission,
  authHasProductionOrderViewPermission,
} from '../../../core/manufacturing/production-order-permissions';
import {
  ProductionWorkOrderStatus,
  type ProductionOrderComponentDto,
  type ProductionOrderDetailDto,
  type ReceiveProductionByProductPayload,
} from '../../../core/manufacturing/production-order.model';
import { ProductionOrdersService } from '../../../core/manufacturing/production-orders.service';
import { ProductsService } from '../../../core/products/products.service';
import { WarehousesService } from '../../../core/warehouses/warehouses.service';
import {
  canReceiveProduction,
  remainingProductionQty,
} from '../production-order.util';
import {
  PRODUCTION_RECEIPT_REASON_CODES,
  componentDisplayName,
  reasonCodeLabelKey,
  validateBatchRequirement,
  validateByProductRow,
  validateReceivedQty,
  validateScrapReason,
  type ProductionReceiptValidationErrorKey,
} from './production-receipt.util';

interface ByProductRowView {
  component: ProductionOrderComponentDto;
  receivedQty: number;
  destinationWarehousePublicId: string;
  validationError: ProductionReceiptValidationErrorKey | null;
}

@Component({
  selector: 'app-production-receipt',
  imports: [RouterLink, TranslatePipe, DecimalPipe],
  templateUrl: './production-receipt.component.html',
  styleUrl: './production-receipt.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductionReceiptComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ProductionOrdersService);
  private readonly productsApi = inject(ProductsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly reasonCodes = PRODUCTION_RECEIPT_REASON_CODES;
  protected readonly reasonCodeLabelKey = reasonCodeLabelKey;

  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);
  protected readonly message = createTransientMessageSignal();
  protected readonly detail = signal<ProductionOrderDetailDto | null>(null);
  protected readonly product = signal<ProductDetailDto | null>(null);
  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly byProductRows = signal<ByProductRowView[]>([]);

  protected readonly producedQty = signal(0);
  protected readonly scrapQty = signal(0);
  protected readonly reasonCode = signal('');
  protected readonly batchNo = signal('');
  protected readonly notes = signal('');

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly remainingQty = computed(() => {
    const d = this.detail();
    return d ? remainingProductionQty(d.plannedQty, d.actualProducedQty) : 0;
  });

  protected readonly productLabel = computed(() => {
    const p = this.product();
    if (p) {
      const name = this.i18n.lang() === 'en' ? p.nameEn : p.nameAr;
      return p.code?.trim() ? `${p.code} — ${name}` : name;
    }
    const d = this.detail();
    if (!d) {
      return '—';
    }
    const row = d.components.find((c) => !c.isByProduct);
    if (!row) {
      return '—';
    }
    return componentDisplayName(row, this.i18n.lang());
  });

  protected readonly workstationLabel = computed(() => {
    const d = this.detail();
    if (!d) {
      return '—';
    }
    const active =
      d.workOrders.find((wo) => wo.status === ProductionWorkOrderStatus.InProgress) ??
      d.workOrders.find((wo) => wo.status === ProductionWorkOrderStatus.Pending);
    if (!active) {
      return '—';
    }
    const name =
      this.i18n.lang() === 'en' ? active.workCenterNameEn : active.workCenterNameAr;
    const display = name?.trim() || active.workCenterCode?.trim() || '—';
    return active.workCenterCode?.trim() ? `${display} (${active.workCenterCode})` : display;
  });

  protected readonly producedQtyError = computed(() =>
    validateReceivedQty(this.producedQty(), this.remainingQty()),
  );

  protected readonly scrapReasonError = computed(() =>
    validateScrapReason(this.scrapQty(), this.reasonCode()),
  );

  protected readonly batchError = computed(() => {
    const p = this.product();
    return validateBatchRequirement(!!p?.hasBatch, this.batchNo(), null);
  });

  protected readonly canSubmit = computed(() => {
    if (!this.hasEditPermission() || this.submitting()) {
      return false;
    }
    const d = this.detail();
    if (!d || !canReceiveProduction(d.status)) {
      return false;
    }
    if (this.producedQtyError() || this.scrapReasonError() || this.batchError()) {
      return false;
    }
    if (this.producedQty() <= 0) {
      return false;
    }
    return !this.byProductRows().some((row) => row.validationError);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('manufacturingProductionReceipt.noPermission'), 'production-receipt-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasProductionOrderViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasProductionOrderEditPermission(this.auth);
  }

  protected formatQty(qty: number): string {
    return qty.toLocaleString(this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    });
  }

  protected componentName(row: ProductionOrderComponentDto): string {
    return componentDisplayName(row, this.i18n.lang());
  }

  protected warehouseLabel(publicId: string): string {
    const wh = this.warehouses().find((item) => item.publicId === publicId);
    if (!wh) {
      return '—';
    }
    const name = this.i18n.lang() === 'en' ? wh.nameEn : wh.nameAr;
    return wh.code?.trim() ? `${name} (${wh.code})` : name;
  }

  protected backToHub(): void {
    void this.router.navigate(['/app/manufacturing/production-receipt']);
  }

  protected onProducedQtyChange(value: string): void {
    const qty = Number.parseFloat(value);
    this.producedQty.set(Number.isFinite(qty) ? qty : 0);
  }

  protected onScrapQtyChange(value: string): void {
    const qty = Number.parseFloat(value);
    this.scrapQty.set(Number.isFinite(qty) ? qty : 0);
  }

  protected onReasonCodeChange(value: string): void {
    this.reasonCode.set(value);
  }

  protected onBatchNoChange(value: string): void {
    this.batchNo.set(value);
  }

  protected onNotesChange(value: string): void {
    this.notes.set(value);
  }

  protected onByProductQtyChange(publicId: string, value: string): void {
    const qty = Number.parseFloat(value);
    this.byProductRows.update((rows) =>
      rows.map((row) => {
        if (row.component.publicId !== publicId) {
          return row;
        }
        const receivedQty = Number.isFinite(qty) ? qty : 0;
        return {
          ...row,
          receivedQty,
          validationError: validateByProductRow(receivedQty, row.destinationWarehousePublicId),
        };
      }),
    );
  }

  protected onByProductWarehouseChange(publicId: string, value: string): void {
    this.byProductRows.update((rows) =>
      rows.map((row) => {
        if (row.component.publicId !== publicId) {
          return row;
        }
        return {
          ...row,
          destinationWarehousePublicId: value,
          validationError: validateByProductRow(row.receivedQty, value),
        };
      }),
    );
  }

  protected validationMessage(key: ProductionReceiptValidationErrorKey | null): string {
    return key ? this.i18n.translate(key) : '';
  }

  protected confirmReceipt(): void {
    const id = this.publicId();
    const d = this.detail();
    if (!id || !d || !this.canSubmit()) {
      return;
    }

    const producedError = validateReceivedQty(this.producedQty(), this.remainingQty());
    if (producedError) {
      this.error.set(this.i18n.translate(producedError));
      return;
    }

    const byProducts: ReceiveProductionByProductPayload[] = this.byProductRows()
      .filter((row) => row.receivedQty > 0 && !row.validationError)
      .map((row) => ({
        byProductComponentPublicId: row.component.publicId,
        receivedQty: row.receivedQty,
        destinationWarehousePublicId: row.destinationWarehousePublicId,
      }));

    const notes = this.notes().trim();
    const isAr = this.i18n.lang() === 'ar';

    this.submitting.set(true);
    this.api
      .receiveProduction(id, {
        receivedQty: this.producedQty(),
        scrapQty: this.scrapQty(),
        reasonCode: this.reasonCode().trim() || null,
        batchNo: this.batchNo().trim() || null,
        notesAr: isAr ? notes || null : null,
        notesEn: !isAr ? notes || null : null,
        byProducts: byProducts.length > 0 ? byProducts : null,
      })
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('manufacturingProductionReceipt.confirmSuccess'));
          this.load();
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private load(): void {
    const id = this.publicId();
    if (!id || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }

    this.loading.set(true);
    this.api
      .getByPublicId(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          if (!canReceiveProduction(detail.status)) {
            this.error.set(this.i18n.translate('manufacturingProductionReceipt.invalidStatus'));
            void this.router.navigate(['/app/manufacturing/production-orders', id]);
            return;
          }
          this.detail.set(detail);
          this.producedQty.set(0);
          this.scrapQty.set(0);
          this.reasonCode.set('');
          this.batchNo.set('');
          this.notes.set('');
          this.loadRelated(id, detail);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(this.resolveError(err));
        },
      });
  }

  private loadRelated(orderPublicId: string, detail: ProductionOrderDetailDto): void {
    forkJoin({
      product: this.productsApi.getByPublicId(detail.productPublicId),
      byProducts: this.api.getByProducts(orderPublicId),
      warehouses: this.warehousesApi.lookup({ branchPublicId: detail.branchPublicId }),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ product, byProducts, warehouses }) => {
          this.product.set(product);
          this.warehouses.set(warehouses ?? []);
          const defaultWarehouse =
            detail.targetWarehousePublicId ||
            warehouses.find((w) => w.publicId)?.publicId ||
            '';
          this.byProductRows.set(
            (byProducts ?? []).map((component) => ({
              component,
              receivedQty: 0,
              destinationWarehousePublicId:
                component.destinationWarehousePublicId ?? defaultWarehouse,
              validationError: null,
            })),
          );
        },
        error: () => {
          this.product.set(null);
          this.warehouses.set([]);
          this.byProductRows.set([]);
        },
      });
  }

  private resolveError(err: unknown): string {
    const key = resolveProductionOrderErrorKey(err);
    if (key) {
      return this.i18n.translate(key);
    }
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('manufacturingProductionReceipt.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
