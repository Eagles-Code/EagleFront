import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { SalesPrintService } from '../../../../core/sales/sales-print.service';
import {
  type SalesInvoiceDetailDto,
  type SalesInvoiceLineDto,
} from '../../../../core/sales/sales-invoice.model';
import {
  authHasSalesInvoiceApprovePermission,
  authHasSalesInvoiceEditPermission,
  authHasSalesInvoicePrintPermission,
  authHasSalesInvoiceViewPermission,
} from '../../../../core/sales/sales-invoice-permissions';
import { resolveSalesInvoiceError } from '../../../../core/sales/sales-invoice-error.util';
import { SalesInvoicesService } from '../../../../core/sales/sales-invoices.service';
import {
  canEditSalesInvoice,
  canPostSalesInvoice,
  displayStatusBadgeClass,
  displayStatusLabelKey,
  formatSalesInvoiceDate,
  inferSettlementTerms,
  settlementTermsLabelKey,
} from '../sales-invoice.util';

@Component({
  selector: 'app-sales-invoice-detail',
  imports: [RouterLink, TranslatePipe, DecimalPipe],
  templateUrl: './sales-invoice-detail.component.html',
  styleUrls: [
    '../../_sales-badges.scss',
    './sales-invoice-detail.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesInvoiceDetailComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SalesInvoicesService);
  private readonly auth = inject(AuthService);
  private readonly printService = inject(SalesPrintService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<SalesInvoiceDetailDto | null>(null);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasSalesInvoiceViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasSalesInvoiceEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasSalesInvoiceApprovePermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasSalesInvoicePrintPermission(this.auth);
  }

  protected canEdit(): boolean {
    const d = this.detail();
    return !!d && canEditSalesInvoice(d.status) && this.hasEditPermission();
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostSalesInvoice(d.status) && this.hasApprovePermission();
  }

  protected statusLabel(d: SalesInvoiceDetailDto): string {
    return this.i18n.translate(displayStatusLabelKey(d));
  }

  protected statusClass(d: SalesInvoiceDetailDto): string {
    return displayStatusBadgeClass(d);
  }

  protected branchName(d: SalesInvoiceDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
  }

  protected warehouseName(d: SalesInvoiceDetailDto): string {
    return this.i18n.lang() === 'en' ? d.warehouseNameEn : d.warehouseNameAr;
  }

  protected customerName(d: SalesInvoiceDetailDto): string {
    const ar = d.customerNameAr?.trim();
    const en = d.customerNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected lineProductName(line: SalesInvoiceLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitName(line: SalesInvoiceLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected settlementLabel(d: SalesInvoiceDetailDto): string {
    return this.i18n.translate(settlementTermsLabelKey(inferSettlementTerms(d)));
  }

  protected hasSerialColumns(d: SalesInvoiceDetailDto): boolean {
    return d.lines.some((l) => l.serialNumbers?.length);
  }

  protected hasBatchColumns(d: SalesInvoiceDetailDto): boolean {
    return d.lines.some((l) => l.batchNo?.trim() || l.batchPublicId);
  }

  protected formatDate(dateLike: string | null | undefined): string {
    return formatSalesInvoiceDate(dateLike, this.i18n.lang());
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/sales/invoices');
  }

  protected print(): void {
    const d = this.detail();
    if (!d || !this.hasPrintPermission()) return;
    this.printService
      .printInvoice(d.publicId, { fileName: `sales-invoice-${d.documentNo}` })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  protected goPost(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;
    void this.router.navigate(['/app/sales/invoices', d.publicId, 'post']);
  }

  private load(): void {
    const publicId = this.route.snapshot.paramMap.get('publicId') ?? '';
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
    return resolveSalesInvoiceError(err, this.i18n, 'salesInvoiceDetail.loadError');
  }
}
