import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { DecimalFormatPipe } from '../../../../core/currency';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, finalize, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { authHasGoodsReceiptCreatePermission } from '../../../../core/purchases/goods-receipt-permissions';
import { GoodsReceiptsService } from '../../../../core/purchases/goods-receipts.service';
import {
  DocumentStatus,
  type PurchaseOrderDetailDto,
  type PurchaseOrderLineDto,
  type PurchaseOrderListItemDto,
} from '../../../../core/purchases/purchase-order.model';
import { PurchaseOrdersService } from '../../../../core/purchases/purchase-orders.service';

const PO_SEARCH_DEBOUNCE_MS = 300;
const PO_GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizePoSearchTerm(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.startsWith('#') ? trimmed.slice(1).trim() : trimmed;
}

interface PoSearchOption {
  publicId: string;
  documentNo: string;
  supplierName: string;
  status: number;
}

interface ReceiveLineDraft {
  purchaseOrderItemPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  unitNameAr: string;
  unitNameEn: string;
  orderedQty: number;
  remainingQty: number;
  qty: number;
}

@Component({
  selector: 'app-add-edit-goods-receipt',
  imports: [TranslatePipe, DecimalPipe, RouterLink, FormsModule,
    DecimalFormatPipe,
  ],
  templateUrl: './add-edit-goods-receipt.component.html',
  styleUrl: './add-edit-goods-receipt.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditGoodsReceiptComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly api = inject(GoodsReceiptsService);
  private readonly ordersApi = inject(PurchaseOrdersService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly poSearchRequest = new Subject<string>();
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);  protected readonly purchaseOrderPublicId = signal('');
  protected readonly poSearch = signal('');
  protected readonly poPickerOpen = signal(false);
  protected readonly poSearchLoading = signal(false);
  protected readonly poSearchAttempted = signal(false);
  protected readonly poOptions = signal<PoSearchOption[]>([]);
  protected readonly receiptDate = signal(new Date().toISOString().slice(0, 10));
  protected readonly notesAr = signal('');
  protected readonly notesEn = signal('');
  protected readonly order = signal<PurchaseOrderDetailDto | null>(null);
  protected readonly lines = signal<ReceiveLineDraft[]>([]);

  constructor() {
    effect(() => {
      if (!this.hasCreatePermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('goodsReceiptForm.noPermission'), 'add-edit-goods-receipt-perm-0');
      }
    });

    this.poSearchRequest
      .pipe(
        debounceTime(PO_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = normalizePoSearchTerm(q);
          if (trimmed.length < 2 && !PO_GUID_RE.test(trimmed)) {
            this.poOptions.set([]);
            this.poSearchAttempted.set(false);
            return EMPTY;
          }
          this.poSearchAttempted.set(true);
          this.poSearchLoading.set(true);

          if (PO_GUID_RE.test(trimmed)) {
            return this.ordersApi.getByPublicId(trimmed).pipe(
              map((order) => {
                if (
                  !order ||
                  (order.status !== DocumentStatus.Posted && order.status !== DocumentStatus.UnderDelivery)
                ) {
                  return [] as PoSearchOption[];
                }
                return [this.toPoOptionFromDetail(order)];
              }),
              catchError(() => of([] as PoSearchOption[])),
              finalize(() => this.poSearchLoading.set(false)),
            );
          }

          return this.ordersApi
            .listPaged({
              pageNumber: 1,
              pageSize: 20,
              search: trimmed,
              availableForGoodsReceipt: true,
            })
            .pipe(
              map((page) => (page.items ?? []).map((row) => this.toPoOption(row))),
              catchError(() => of([] as PoSearchOption[])),
              finalize(() => this.poSearchLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.poOptions.set(items));

    const poPid = this.route.snapshot.queryParamMap.get('purchaseOrderPublicId') ?? '';
    if (poPid) {
      this.purchaseOrderPublicId.set(poPid);
      this.loadOrder(poPid);
    }
  }

  protected hasCreatePermission(): boolean {
    return authHasGoodsReceiptCreatePermission(this.auth);
  }

  protected onPoSearchInput(value: string): void {
    this.poSearch.set(value);
    this.poPickerOpen.set(true);
    this.purchaseOrderPublicId.set('');
    this.order.set(null);
    this.lines.set([]);
    this.poSearchRequest.next(value);
  }

  protected selectPoOption(option: PoSearchOption): void {
    this.poSearch.set(`#${option.documentNo}`);
    this.poPickerOpen.set(false);
    this.purchaseOrderPublicId.set(option.publicId);
    this.loadOrder(option.publicId);
  }

  protected clearPo(): void {
    this.poSearch.set('');
    this.purchaseOrderPublicId.set('');
    this.order.set(null);
    this.lines.set([]);
    this.poOptions.set([]);
    this.poSearchAttempted.set(false);
  }

  protected loadOrder(publicId?: string): void {
    const id = (publicId ?? this.purchaseOrderPublicId()).trim();
    if (!id) return;
    this.loading.set(true);    this.ordersApi
      .getByPublicId(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('goodsReceiptForm.loadOrderError'));
          return of(null);
        }),
      )
      .subscribe((order) => {
        if (!order) return;
        if (order.status !== DocumentStatus.Posted && order.status !== DocumentStatus.UnderDelivery) {
          this.error.set(this.i18n.translate('goodsReceiptForm.orderNotEligible'));
          return;
        }
        this.order.set(order);
        this.purchaseOrderPublicId.set(order.publicId);
        this.poSearch.set(`#${order.documentNo}`);
        this.lines.set(
          order.lines
            .map((l) => this.toDraft(l))
            .filter((l) => l.remainingQty > 0),
        );
      });
  }

  protected productName(line: ReceiveLineDraft): string {
    return this.i18n.lang() === 'en' ? line.productNameEn || line.productNameAr : line.productNameAr || line.productNameEn;
  }

  protected unitName(line: ReceiveLineDraft): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn || line.unitNameAr : line.unitNameAr || line.unitNameEn;
  }

  protected updateQty(publicId: string, qty: number): void {
    this.lines.update((rows) =>
      rows.map((r) =>
        r.purchaseOrderItemPublicId === publicId
          ? { ...r, qty: Math.max(0, Math.min(r.remainingQty, Number(qty) || 0)) }
          : r,
      ),
    );
  }

  protected receiveAllRemaining(): void {
    this.lines.update((rows) => rows.map((r) => ({ ...r, qty: r.remainingQty })));
  }

  protected save(): void {
    const order = this.order();
    if (!order) {
      this.error.set(this.i18n.translate('goodsReceiptForm.orderRequired'));
      return;
    }
    const selected = this.lines().filter((l) => l.qty > 0);
    if (!selected.length) {
      this.error.set(this.i18n.translate('goodsReceiptForm.needsLines'));
      return;
    }
    this.saving.set(true);    this.api
      .createDraft({
        purchaseOrderPublicId: order.publicId,
        warehousePublicId: order.warehousePublicId,
        receiptDate: new Date(this.receiptDate()).toISOString(),
        notesAr: this.notesAr().trim() || null,
        notesEn: this.notesEn().trim() || null,
        lines: selected.map((l) => ({
          purchaseOrderItemPublicId: l.purchaseOrderItemPublicId,
          qty: l.qty,
        })),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
        catchError(() => {
          this.error.set(this.i18n.translate('goodsReceiptForm.saveError'));
          return of(null);
        }),
      )
      .subscribe((id) => {
        if (id) void this.router.navigate(['/app/purchases/goods-receipts', id]);
      });
  }

  private toPoOption(row: PurchaseOrderListItemDto): PoSearchOption {
    const supplierName =
      this.i18n.lang() === 'en'
        ? row.supplierNameEn || row.supplierNameAr
        : row.supplierNameAr || row.supplierNameEn;
    return {
      publicId: row.publicId,
      documentNo: row.documentNo,
      supplierName,
      status: row.status,
    };
  }

  private toPoOptionFromDetail(order: PurchaseOrderDetailDto): PoSearchOption {
    const supplierName =
      this.i18n.lang() === 'en'
        ? order.supplierNameEn || order.supplierNameAr
        : order.supplierNameAr || order.supplierNameEn;
    return {
      publicId: order.publicId,
      documentNo: order.documentNo,
      supplierName,
      status: order.status,
    };
  }

  private toDraft(line: PurchaseOrderLineDto): ReceiveLineDraft {
    const remaining = line.remainingToReceive ?? Math.max(0, line.qty - (line.receivedQty ?? 0));
    return {
      purchaseOrderItemPublicId: line.publicId,
      productCode: line.productCode,
      productNameAr: line.productNameAr,
      productNameEn: line.productNameEn,
      unitNameAr: line.unitNameAr,
      unitNameEn: line.unitNameEn,
      orderedQty: line.qty,
      remainingQty: remaining,
      qty: remaining,
    };
  }
}
