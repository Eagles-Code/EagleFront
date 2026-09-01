import {createToastErrorSignal, createTransientMessageSignal } from '../../../../core/ui/transient-message.util';
import { CurrencyAmountOnlyPipe } from '../../../../core/currency';
import { DecimalFormatPipe } from '../../../../core/currency';
import { CurrencyAmountPipe } from '../../../../core/currency';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpClient } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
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

@Component({
  selector: 'app-purchase-invoice-detail',
  imports: [RouterLink, TranslatePipe, DecimalPipe, PurchaseInvoicePostModalComponent, DocumentAttachmentsSectionComponent,
    CurrencyAmountPipe,
  
    DecimalFormatPipe,
  
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './purchase-invoice-detail.component.html',
  styleUrl: './purchase-invoice-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseInvoiceDetailComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PurchaseInvoicesService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);  protected readonly message = createTransientMessageSignal();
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

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseInvoiceManagement.noPermission'), 'purchase-invoice-detail-perm-0');
      }
    });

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
    this.attachmentUploadBusy.set(true);    this.api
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
    this.attachmentUploadBusy.set(true);    this.api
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
    this.actionBusy.set(true);    action()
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
    this.loading.set(true);    this.api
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
