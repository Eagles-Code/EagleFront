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
import { catchError, finalize, of, switchMap } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  PurchaseSettlementTerms,
  type PurchaseInvoiceDetailDto,
  type PurchaseInvoiceDraftPayload,
  type PurchaseInvoiceLineDto,
} from '../../../../core/purchases/purchase-invoice.model';
import {
  authHasPurchaseInvoiceApprovePermission,
  authHasPurchaseInvoiceEditPermission,
  authHasPurchaseInvoiceViewPermission,
} from '../../../../core/purchases/purchase-invoice-permissions';
import { PrintExportFacade } from '../../../../core/print-export/services/print-export-facade.service';
import { resolvePurchaseInvoiceError } from '../../../../core/purchases/purchase-invoice-error.util';
import { PurchaseInvoicesService } from '../../../../core/purchases/purchase-invoices.service';
import {
  PurchaseInvoicePostModalComponent,
  type PurchaseInvoicePostConfirm,
} from '../purchase-invoice-post-modal/purchase-invoice-post-modal.component';
import { buildPurchaseInvoicePrintDocument } from '../purchase-invoice-print.util';
import {
  canEditPurchaseInvoice,
  canPostPurchaseInvoice,
  displayStatusBadgeClass,
  displayStatusLabelKey,
  formatPurchaseInvoiceDate,
  settlementTermsLabelKey,
} from '../purchase-invoice.util';

@Component({
  selector: 'app-purchase-invoice-detail',
  imports: [RouterLink, TranslatePipe, DecimalPipe, PurchaseInvoicePostModalComponent],
  templateUrl: './purchase-invoice-detail.component.html',
  styleUrl: './purchase-invoice-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseInvoiceDetailComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PurchaseInvoicesService);
  private readonly auth = inject(AuthService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly detail = signal<PurchaseInvoiceDetailDto | null>(null);
  protected readonly postModalOpen = signal(false);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly formatDate = formatPurchaseInvoiceDate;
  protected readonly settlementTermsLabelKey = settlementTermsLabelKey;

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

  protected lineProductName(line: PurchaseInvoiceLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitName(line: PurchaseInvoiceLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected hasBatchColumns(d: PurchaseInvoiceDetailDto): boolean {
    return d.lines.some((l) => l.batchNo?.trim() || l.productionDate || l.expiryDate);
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

  protected openPostModal(): void {
    if (!this.canPost()) return;
    this.postModalOpen.set(true);
  }

  protected closePostModal(): void {
    this.postModalOpen.set(false);
  }

  protected onPostConfirmed(result: PurchaseInvoicePostConfirm): void {
    const d = this.detail();
    if (!d) return;
    this.postModalOpen.set(false);
    this.actionBusy.set(true);
    this.error.set(null);

    const payload = this.buildPostUpdatePayload(d, result);
    this.api
      .updateDraft(d.publicId, payload)
      .pipe(
        switchMap(() =>
          this.api.post(d.publicId, {
            paymentSafePublicId: result.paymentSafePublicId,
          }),
        ),
        finalize(() => this.actionBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate('purchaseInvoiceDetail.postSuccess'));
          this.load();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private buildPostUpdatePayload(
    d: PurchaseInvoiceDetailDto,
    result: PurchaseInvoicePostConfirm,
  ): PurchaseInvoiceDraftPayload {
    const isCash = result.settlementTerms === PurchaseSettlementTerms.Cash;
    const paidAmount = isCash ? d.netTotal : d.paidAmount;
    return {
      branchPublicId: d.branchPublicId,
      warehousePublicId: d.warehousePublicId,
      supplierPartnerPublicId: d.supplierPartnerPublicId,
      currencyPublicId: d.currencyPublicId,
      settlementTerms: result.settlementTerms,
      invoiceDate: d.invoiceDate,
      dueDate: d.dueDate,
      supplierInvoiceNo: d.supplierInvoiceNo,
      notesAr: d.notesAr,
      notesEn: d.notesEn,
      exchangeRate: d.exchangeRate,
      subTotal: d.subTotal,
      discountType: d.discountType,
      discountValue: d.discountValue,
      discountAmount: d.discountAmount,
      taxAmount: d.taxAmount,
      extraAmount: d.extraAmount,
      netTotal: d.netTotal,
      paidAmount,
      rowVersion: d.rowVersion,
      lines: d.lines.map((l) => ({
        productPublicId: l.productPublicId,
        productVariantPublicId: l.productVariantPublicId,
        unitPublicId: l.unitPublicId,
        qty: l.qty,
        unitCost: l.unitCost,
        lineTotal: l.lineTotal,
        discountAmount: l.discountAmount,
        taxAmount: l.taxAmount,
        netLineTotal: l.netLineTotal,
        batchPublicId: l.batchPublicId,
        batchNo: l.batchNo,
        productionDate: l.productionDate,
        expiryDate: l.expiryDate,
      })),
    };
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
