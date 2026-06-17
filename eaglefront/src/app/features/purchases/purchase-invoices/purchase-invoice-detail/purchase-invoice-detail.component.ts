import { createTransientMessageSignal } from '../../../../core/ui/transient-message.util';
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
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  type PurchaseInvoiceDetailDto,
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
  imports: [RouterLink, TranslatePipe, DecimalPipe],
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
  protected readonly message = createTransientMessageSignal();
  protected readonly detail = signal<PurchaseInvoiceDetailDto | null>(null);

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
    this.runAction(() => this.api.post(d.publicId, {}), 'purchaseInvoiceDetail.postSuccess');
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
