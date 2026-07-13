import { createTransientMessageSignal } from '../../../../core/ui/transient-message.util';
import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  type PurchaseOrderAttachmentDto,
  type PurchaseOrderDetailDto,
  type PurchaseOrderLineDto,
} from '../../../../core/purchases/purchase-order.model';
import {
  authHasPurchaseOrderApprovePermission,
  authHasPurchaseOrderEditPermission,
  authHasPurchaseOrderViewPermission,
} from '../../../../core/purchases/purchase-order-permissions';
import { PrintExportFacade } from '../../../../core/print-export/services/print-export-facade.service';
import { resolvePurchaseOrderError } from '../../../../core/purchases/purchase-order-error.util';
import { PurchaseOrdersService } from '../../../../core/purchases/purchase-orders.service';
import { buildPurchaseOrderPrintDocument } from '../purchase-order-print.util';
import {
  canCancelPurchaseOrder,
  canCompletePurchaseOrder,
  canEditPurchaseOrder,
  canPostPurchaseOrder,
  canStartDeliveryPurchaseOrder,
  formatPurchaseOrderDate,
  formatPurchaseOrderFileSize,
  purchaseOrderStatusBadgeClass,
  purchaseOrderStatusLabelKey,
} from '../purchase-order.util';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-purchase-order-detail',
  imports: [
    RouterLink,
    TranslatePipe,
    DecimalPipe,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './purchase-order-detail.component.html',
  styleUrl: './purchase-order-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseOrderDetailComponent {
  @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;

  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PurchaseOrdersService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly uploadBusy = signal(false);
  protected readonly downloadBusyId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly message = createTransientMessageSignal();
  protected readonly detail = signal<PurchaseOrderDetailDto | null>(null);

  private pendingPrint = false;

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly formatDate = formatPurchaseOrderDate;
  protected readonly formatFileSize = formatPurchaseOrderFileSize;
  protected readonly statusLabelKey = purchaseOrderStatusLabelKey;
  protected readonly statusBadgeClass = purchaseOrderStatusBadgeClass;

  protected readonly pageTitle = computed(() => {
    const d = this.detail();
    return d
      ? `${this.i18n.translate('purchaseOrderDetail.pageTitle')} #${d.documentNo}`
      : this.i18n.translate('purchaseOrderDetail.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const d = this.detail();
    return d ? this.supplierName(d) : null;
  });

  constructor() {
    const nav = this.router.getCurrentNavigation();
    this.pendingPrint = nav?.extras?.state?.['print'] === true;
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected progressPercentLabel(d: PurchaseOrderDetailDto): number {
    return Math.round(d.progressPercent ?? 0);
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseOrderViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasPurchaseOrderEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasPurchaseOrderApprovePermission(this.auth);
  }

  protected canEdit(): boolean {
    const d = this.detail();
    return !!d && canEditPurchaseOrder(d.status) && this.hasEditPermission();
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostPurchaseOrder(d.status) && this.hasApprovePermission() && !this.actionBusy();
  }

  protected canStartDelivery(): boolean {
    const d = this.detail();
    return !!d && canStartDeliveryPurchaseOrder(d.status) && this.hasEditPermission() && !this.actionBusy();
  }

  protected canComplete(): boolean {
    const d = this.detail();
    return !!d && canCompletePurchaseOrder(d.status) && this.hasEditPermission() && !this.actionBusy();
  }

  protected canCancel(): boolean {
    const d = this.detail();
    return !!d && canCancelPurchaseOrder(d.status) && this.hasEditPermission() && !this.actionBusy();
  }

  protected canUploadAttachment(): boolean {
    const d = this.detail();
    return !!d && canEditPurchaseOrder(d.status) && this.hasEditPermission();
  }

  protected branchName(d: PurchaseOrderDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
  }

  protected warehouseName(d: PurchaseOrderDetailDto): string {
    return this.i18n.lang() === 'en' ? d.warehouseNameEn : d.warehouseNameAr;
  }

  protected supplierName(d: PurchaseOrderDetailDto): string {
    const ar = d.supplierNameAr?.trim();
    const en = d.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected lineProductName(line: PurchaseOrderLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitName(line: PurchaseOrderLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/purchases/orders');
  }

  protected print(): void {
    const d = this.detail();
    if (!d) return;
    this.printExport.preview(buildPurchaseOrderPrintDocument(d, this.i18n), {
      resourceCode: 'purchases.purchase-order',
      fileName: `purchase-order-${d.documentNo}`,
      documentKind: 'purchase-order',
    });
  }

  protected post(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;
    this.runAction(() => this.api.post(d.publicId), 'purchaseOrderDetail.postSuccess', true);
  }

  protected startDelivery(): void {
    const d = this.detail();
    if (!d || !this.canStartDelivery()) return;
    this.runAction(() => this.api.startDelivery(d.publicId), 'purchaseOrderDetail.startDeliverySuccess');
  }

  protected complete(): void {
    const d = this.detail();
    if (!d || !this.canComplete()) return;
    this.runAction(() => this.api.complete(d.publicId), 'purchaseOrderDetail.completeSuccess');
  }

  protected cancelOrder(): void {
    const d = this.detail();
    if (!d || !this.canCancel()) return;
    this.runAction(() => this.api.cancel(d.publicId), 'purchaseOrderDetail.cancelSuccess');
  }

  protected triggerUpload(): void {
    this.fileInput?.nativeElement?.click();
  }

  protected onFileSelected(event: Event): void {
    const d = this.detail();
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!d || !file || !this.canUploadAttachment()) return;

    this.uploadBusy.set(true);
    this.error.set(null);
    this.api
      .uploadAttachment(d.publicId, file, file.name)
      .pipe(finalize(() => this.uploadBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected download(att: PurchaseOrderAttachmentDto): void {
    const d = this.detail();
    if (!d) return;
    this.downloadBusyId.set(att.publicId);
    this.http
      .get(`purchases/orders/${encodeURIComponent(d.publicId)}/attachments/${encodeURIComponent(att.publicId)}`, {
        responseType: 'blob',
      })
      .pipe(finalize(() => this.downloadBusyId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = att.fileName;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected deleteAttachment(att: PurchaseOrderAttachmentDto): void {
    const d = this.detail();
    if (!d || !this.canUploadAttachment()) return;
    this.downloadBusyId.set(att.publicId);
    this.api
      .deleteAttachment(d.publicId, att.publicId)
      .pipe(finalize(() => this.downloadBusyId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private load(options?: { printAfter?: boolean }): void {
    const publicId = this.publicId();
    if (!publicId || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getByPublicId(publicId)
      .pipe(
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((detail) => {
        this.detail.set(detail);
        const shouldPrint = (options?.printAfter || this.pendingPrint) && detail;
        this.pendingPrint = false;
        if (shouldPrint) {
          this.print();
        }
      });
  }

  private runAction(
    action: () => ReturnType<PurchaseOrdersService['post']>,
    successKey: string,
    printAfter = false,
  ): void {
    this.actionBusy.set(true);
    this.error.set(null);
    action()
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate(successKey));
          this.load({ printAfter });
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    return resolvePurchaseOrderError(err, this.i18n, 'purchaseOrderDetail.loadError');
  }
}
