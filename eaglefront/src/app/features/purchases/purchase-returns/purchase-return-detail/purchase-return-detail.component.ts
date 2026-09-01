import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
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
import { PurchaseSettlementTerms, DocumentStatus } from '../../../../core/purchases/purchase-invoice.model';
import { PrintExportFacade } from '../../../../core/print-export/services/print-export-facade.service';
import type { PurchaseReturnDetailDto, PurchaseReturnLineDto } from '../../../../core/purchases/purchase-return.model';
import {
  authHasPurchaseReturnApprovePermission,
  authHasPurchaseReturnEditPermission,
  authHasPurchaseReturnPrintPermission,
  authHasPurchaseReturnViewPermission,
} from '../../../../core/purchases/purchase-return-permissions';
import { resolvePurchaseReturnError } from '../../../../core/purchases/purchase-return-error.util';
import { PurchaseReturnsService } from '../../../../core/purchases/purchase-returns.service';
import { buildPurchaseReturnPrintDocument } from '../purchase-return-print.util';
import {
  canEditPurchaseReturn,
  canPostPurchaseReturn,
  displayReturnStatusBadgeClass,
  displayReturnStatusLabelKey,
  formatPurchaseReturnDate,
  reasonLabel,
} from '../purchase-return.util';

@Component({
  selector: 'app-purchase-return-detail',
  imports: [RouterLink, TranslatePipe, DecimalPipe, DocumentAttachmentsSectionComponent,
    CurrencyAmountPipe,
  
    DecimalFormatPipe,
  
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './purchase-return-detail.component.html',
  styleUrl: './purchase-return-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseReturnDetailComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly PurchaseSettlementTerms = PurchaseSettlementTerms;

  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PurchaseReturnsService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);  protected readonly detail = signal<PurchaseReturnDetailDto | null>(null);
  protected readonly attachmentUploadBusy = signal(false);
  protected readonly attachmentDownloadBusyId = signal<string | null>(null);

  protected readonly attachments = computed(() => {
    const d = this.detail();
    return d ? mapAttachmentsFromDetail(d.attachments ?? []) : [];
  });

  protected readonly canEditAttachments = computed(
    () => this.detail()?.status === DocumentStatus.Draft,
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseReturnManagement.noPermission'), 'purchase-return-detail-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseReturnViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasPurchaseReturnEditPermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasPurchaseReturnPrintPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasPurchaseReturnApprovePermission(this.auth);
  }

  protected canEdit(): boolean {
    const d = this.detail();
    return !!d && canEditPurchaseReturn(d.status) && this.hasEditPermission();
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostPurchaseReturn(d.status) && this.hasApprovePermission();
  }

  protected statusLabel(d: PurchaseReturnDetailDto): string {
    return this.i18n.translate(displayReturnStatusLabelKey(d.status));
  }

  protected statusClass(d: PurchaseReturnDetailDto): string {
    return displayReturnStatusBadgeClass(d.status);
  }

  protected branchName(d: PurchaseReturnDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
  }

  protected warehouseName(d: PurchaseReturnDetailDto): string {
    return this.i18n.lang() === 'en' ? d.warehouseNameEn : d.warehouseNameAr;
  }

  protected supplierName(d: PurchaseReturnDetailDto): string {
    const ar = d.supplierNameAr?.trim();
    const en = d.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected settlementTermsLabel(d: PurchaseReturnDetailDto): string {
    return d.settlementTerms === PurchaseSettlementTerms.Cash
      ? this.i18n.translate('purchaseReturnDetail.settlementCash')
      : this.i18n.translate('purchaseReturnDetail.settlementCredit');
  }

  protected returnReason(d: PurchaseReturnDetailDto): string {
    return reasonLabel(d, this.i18n.lang());
  }

  protected lineProductName(line: PurchaseReturnLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitName(line: PurchaseReturnLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected formatDate(dateLike: string | null | undefined): string {
    return formatPurchaseReturnDate(dateLike, this.i18n.lang());
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/purchases/returns');
  }

  protected print(): void {
    const d = this.detail();
    if (!d || !this.hasPrintPermission()) return;
    this.api
      .getPrint(d.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (printDto) => {
          this.printExport.preview(buildPurchaseReturnPrintDocument(printDto, this.i18n), {
            resourceCode: 'purchases.return',
            fileName: `purchase-return-${printDto.documentNo}`,
            documentKind: 'purchase-return',
          });
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected goPost(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;
    void this.router.navigate(['/app/purchases/returns', d.publicId, 'post']);
  }

  protected onAttachmentUpload(file: File): void {
    const d = this.detail();
    if (!d || !this.canEditAttachments() || !this.hasEditPermission()) return;
    this.attachmentUploadBusy.set(true);    this.api
      .uploadAttachment(d.publicId, file, file.name)
      .pipe(
        finalize(() => this.attachmentUploadBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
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
      .pipe(
        finalize(() => this.attachmentUploadBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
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
      .pipe(
        finalize(() => this.attachmentDownloadBusyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private load(): void {
    const publicId = this.route.snapshot.paramMap.get('publicId') ?? '';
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
    return resolvePurchaseReturnError(err, this.i18n, 'purchaseReturnDetail.loadError');
  }
}
