import { createTransientMessageSignal } from '../../../../core/ui/transient-message.util';
import { HttpClient } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  downloadDocumentAttachment,
  mapAttachmentsFromDetail,
} from '../../../../core/document-attachment/document-attachment-actions.util';
import {
  DocumentAttachmentsSectionComponent,
  type DocumentAttachmentItem,
} from '../../../../core/document-attachment/document-attachments-section.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  DocumentStatus,
  type PurchaseInvoiceDetailDto,
  type PurchaseInvoiceLineDto,
  PurchaseSettlementTerms,
} from '../../../../core/purchases/purchase-invoice.model';
import {
  authHasPurchaseInvoiceApprovePermission,
  authHasPurchaseInvoiceEditPermission,
  authHasPurchaseInvoiceViewPermission,
} from '../../../../core/purchases/purchase-invoice-permissions';
import { PrintExportFacade } from '../../../../core/print-export/services/print-export-facade.service';
import { resolvePurchaseInvoiceError } from '../../../../core/purchases/purchase-invoice-error.util';
import { PurchaseInvoicesService } from '../../../../core/purchases/purchase-invoices.service';
import { buildPurchaseInvoicePrintDocument } from '../purchase-invoice-print.util';
import {
  canEditPurchaseInvoice,
  canPostPurchaseInvoice,
  displayStatusBadgeClass,
  displayStatusLabelKey,
  formatPurchaseInvoiceDate,
  settlementTermsLabelKey,
} from '../purchase-invoice.util';
import {
  PurchaseInvoicePostModalComponent,
  type PurchaseInvoicePostConfirm,
} from '../purchase-invoice-post-modal/purchase-invoice-post-modal.component';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-purchase-invoice-detail',
  imports: [
    RouterLink,
    TranslatePipe,
    DecimalPipe,
    PurchaseInvoicePostModalComponent,
    DocumentAttachmentsSectionComponent,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './purchase-invoice-detail.component.html',
  styleUrl: './purchase-invoice-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseInvoiceDetailComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PurchaseInvoicesService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = createTransientMessageSignal();
  protected readonly detail = signal<PurchaseInvoiceDetailDto | null>(null);
  protected readonly postModalOpen = signal(false);
  protected readonly attachmentUploadBusy = signal(false);
  protected readonly attachmentDownloadBusyId = signal<string | null>(null);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly attachments = computed(() => {
    const d = this.detail();
    return d ? mapAttachmentsFromDetail(d.attachments ?? []) : [];
  });

  protected readonly canEditAttachments = computed(
    () => this.detail()?.status === DocumentStatus.Draft,
  );

  protected readonly formatDate = formatPurchaseInvoiceDate;
  protected readonly settlementTermsLabelKey = settlementTermsLabelKey;

  protected readonly pageTitle = computed(() => {
    const d = this.detail();
    return d
      ? `${this.i18n.translate('purchaseInvoiceDetail.pageTitle')} #${d.documentNo}`
      : this.i18n.translate('purchaseInvoiceDetail.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const d = this.detail();
    return d ? this.supplierName(d) : null;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseInvoiceViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasPurchaseInvoiceEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasPurchaseInvoiceApprovePermission(this.auth);
  }

  protected canEdit(): boolean {
    const d = this.detail();
    return !!d && canEditPurchaseInvoice(d.status) && this.hasEditPermission();
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostPurchaseInvoice(d.status) && this.hasApprovePermission() && !this.actionBusy();
  }

  protected statusLabel(d: PurchaseInvoiceDetailDto): string {
    return this.i18n.translate(displayStatusLabelKey(d));
  }

  protected statusClass(d: PurchaseInvoiceDetailDto): string {
    return displayStatusBadgeClass(d);
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive') || className.includes('unpaid')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  protected branchName(d: PurchaseInvoiceDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
  }

  protected warehouseName(d: PurchaseInvoiceDetailDto): string {
    return this.i18n.lang() === 'en' ? d.warehouseNameEn : d.warehouseNameAr;
  }

  protected supplierName(d: PurchaseInvoiceDetailDto): string {
    const ar = d.supplierNameAr?.trim();
    const en = d.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected costCenterName(d: PurchaseInvoiceDetailDto): string {
    const ctx = d.budgetContext;
    if (!ctx) return '—';
    const ar = ctx.costCenterNameAr?.trim();
    const en = ctx.costCenterNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || ctx.costCenterCode || '—';
    return ar || en || ctx.costCenterCode || '—';
  }

  protected budgetUsedPercent(d: PurchaseInvoiceDetailDto): number {
    const ctx = d.budgetContext;
    if (!ctx?.annualBudget || ctx.annualBudget <= 0) return 0;
    if (ctx.utilizationPercent != null) {
      return Math.min(100, Math.round(ctx.utilizationPercent));
    }
    const used = (ctx.committedAmount ?? 0) + (ctx.actualAmount ?? 0) + d.netTotal;
    return Math.min(100, Math.round((used / ctx.annualBudget) * 100));
  }

  protected lineProductName(line: PurchaseInvoiceLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitName(line: PurchaseInvoiceLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected hasBatchColumns(d: PurchaseInvoiceDetailDto): boolean {
    return d.lines.some((l) => l.batchNo?.trim() || l.productionDate || l.expiryDate);
  }

  protected hasSerialColumns(d: PurchaseInvoiceDetailDto): boolean {
    return d.lines.some((l) => l.serialNo?.trim());
  }

  protected trackingColumnsCount(d: PurchaseInvoiceDetailDto): number {
    let count = 0;
    if (this.hasSerialColumns(d)) {
      count += 1;
    }
    if (this.hasBatchColumns(d)) {
      count += 3;
    }
    return count;
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/purchases/invoices');
  }

  protected print(): void {
    const d = this.detail();
    if (!d) return;
    this.printExport.preview(buildPurchaseInvoicePrintDocument(d, this.i18n), {
      resourceCode: 'purchases.invoice',
      fileName: `purchase-invoice-${d.documentNo}`,
      documentKind: 'purchase-invoice',
    });
  }

  protected postInvoice(): void {
    const d = this.detail();
    if (!d || !this.canPost()) {
      return;
    }
    this.postModalOpen.set(true);
  }

  protected closePostModal(): void {
    this.postModalOpen.set(false);
  }

  protected confirmPostInvoice(confirm: PurchaseInvoicePostConfirm): void {
    const d = this.detail();
    if (!d) return;
    this.postModalOpen.set(false);
    const needsPayment =
      d.settlementTerms === PurchaseSettlementTerms.Cash || (d.paidAmount ?? 0) > 0.0001;
    this.runAction(
      () =>
        this.api.post(d.publicId, {
          paymentMethod: needsPayment ? confirm.paymentMethod ?? undefined : undefined,
          paymentSafePublicId: confirm.paymentSafePublicId,
          paymentBankAccountPublicId: confirm.paymentBankAccountPublicId,
          paymentElectronicWalletPublicId: confirm.paymentElectronicWalletPublicId,
          paymentInstrumentNo: confirm.paymentInstrumentNo,
          idempotencyKey: crypto.randomUUID(),
        }),
      'purchaseInvoiceDetail.postSuccess',
    );
  }

  protected onAttachmentUpload(file: File): void {
    const d = this.detail();
    if (!d || !this.canEditAttachments() || !this.hasEditPermission()) return;
    this.attachmentUploadBusy.set(true);
    this.error.set(null);
    this.api
      .uploadAttachment(d.publicId, file, file.name)
      .pipe(finalize(() => this.attachmentUploadBusy.set(false)))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected onAttachmentDelete(attachmentPublicId: string): void {
    const d = this.detail();
    if (!d || !this.canEditAttachments() || !this.hasEditPermission()) return;
    this.attachmentUploadBusy.set(true);
    this.error.set(null);
    this.api
      .deleteAttachment(d.publicId, attachmentPublicId)
      .pipe(finalize(() => this.attachmentUploadBusy.set(false)))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected onAttachmentDownload(item: DocumentAttachmentItem): void {
    const d = this.detail();
    if (!d) return;
    this.attachmentDownloadBusyId.set(item.publicId);
    downloadDocumentAttachment(
      this.http,
      this.api.attachmentDownloadPath(d.publicId, item.publicId),
      item.fileName,
    )
      .pipe(finalize(() => this.attachmentDownloadBusyId.set(null)))
      .subscribe({
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private runAction(
    action: () => ReturnType<PurchaseInvoicesService['post']>,
    successKey: string,
  ): void {
    this.actionBusy.set(true);
    this.error.set(null);
    action()
      .pipe(finalize(() => this.actionBusy.set(false)))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate(successKey));
          this.load();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private load(): void {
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
      .subscribe((detail) => this.detail.set(detail));
  }

  private resolveError(err: unknown): string {
    return resolvePurchaseInvoiceError(err, this.i18n, 'purchaseInvoiceDetail.loadError');
  }
}
