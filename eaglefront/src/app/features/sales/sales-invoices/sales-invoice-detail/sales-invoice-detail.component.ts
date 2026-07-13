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
import { catchError, finalize, forkJoin, of, switchMap, EMPTY } from 'rxjs';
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
import { SalesPrintService } from '../../../../core/sales/sales-print.service';
import {
  DocumentStatus,
  type SalesInvoiceDetailDto,
  type SalesInvoiceLineDto,
  type SalesInvoiceNavigationQuery,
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
  salesInvoiceNavigationQueryFromParamMap,
  settlementTermsLabelKey,
} from '../sales-invoice.util';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-sales-invoice-detail',
  imports: [
    RouterLink,
    TranslatePipe,
    DecimalPipe,
    DocumentAttachmentsSectionComponent,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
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
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly printService = inject(SalesPrintService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly posting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = signal<string | null>(null);
  protected readonly detail = signal<SalesInvoiceDetailDto | null>(null);
  protected readonly previousPublicId = signal<string | null>(null);
  protected readonly nextPublicId = signal<string | null>(null);
  protected readonly attachmentUploadBusy = signal(false);
  protected readonly attachmentDownloadBusyId = signal<string | null>(null);

  protected readonly attachments = computed(() => {
    const d = this.detail();
    return d ? mapAttachmentsFromDetail(d.attachments ?? []) : [];
  });

  protected readonly canEditAttachments = computed(
    () => this.detail()?.status === DocumentStatus.Draft,
  );

  protected readonly pageTitle = computed(() => {
    const d = this.detail();
    return d
      ? `${this.i18n.translate('salesInvoiceDetail.pageTitle')} #${d.documentNo}`
      : this.i18n.translate('salesInvoiceDetail.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const d = this.detail();
    return d ? this.customerName(d) : null;
  });

  private listContext: SalesInvoiceNavigationQuery = {};

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.listContext = salesInvoiceNavigationQueryFromParamMap(params);
      const d = this.detail();
      if (d) {
        this.loadNavigation(d.publicId);
      }
    });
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

  protected needsPaymentScreen(): boolean {
    const d = this.detail();
    return !!d && d.paidAmount > 0.01;
  }

  protected statusLabel(d: SalesInvoiceDetailDto): string {
    return this.i18n.translate(displayStatusLabelKey(d));
  }

  protected statusClass(d: SalesInvoiceDetailDto): string {
    return displayStatusBadgeClass(d);
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive') || className.includes('unpaid')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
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

  protected goPrevious(): void {
    const id = this.previousPublicId();
    if (!id) return;
    void this.router.navigate(['/app/sales/invoices', id], { queryParams: this.route.snapshot.queryParams });
  }

  protected goNext(): void {
    const id = this.nextPublicId();
    if (!id) return;
    void this.router.navigate(['/app/sales/invoices', id], { queryParams: this.route.snapshot.queryParams });
  }

  protected print(): void {
    const d = this.detail();
    if (!d || !this.hasPrintPermission()) return;
    this.printService
      .printInvoice(d.publicId, { fileName: `sales-invoice-${d.documentNo}` })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  protected onAttachmentUpload(file: File): void {
    const d = this.detail();
    if (!d || !this.canEditAttachments() || !this.hasEditPermission()) return;
    this.attachmentUploadBusy.set(true);
    this.error.set(null);
    this.api
      .uploadAttachment(d.publicId, file, file.name)
      .pipe(
        finalize(() => this.attachmentUploadBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.reloadDetail(d.publicId),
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
      .pipe(
        finalize(() => this.attachmentUploadBusy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.reloadDetail(d.publicId),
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

  protected goPost(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;
    void this.router.navigate(['/app/sales/invoices', d.publicId, 'post']);
  }

  protected confirmPost(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;
    if (this.needsPaymentScreen()) {
      this.goPost();
      return;
    }

    this.posting.set(true);
    this.error.set(null);
    this.success.set(null);
    this.api
      .post(d.publicId, { idempotencyKey: crypto.randomUUID() })
      .pipe(
        switchMap(() =>
          this.printService
            .printInvoice(d.publicId, {
              isDelivery: d.isDelivery,
              layout: d.isDelivery ? 'receipt' : null,
            })
            .pipe(catchError(() => of(undefined))),
        ),
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return EMPTY;
        }),
        finalize(() => this.posting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.success.set(this.i18n.translate('salesInvoiceDetail.postSuccess'));
        this.reloadDetail(d.publicId);
      });
  }

  private load(): void {
    const publicId = this.route.snapshot.paramMap.get('publicId') ?? '';
    this.listContext = salesInvoiceNavigationQueryFromParamMap(this.route.snapshot.queryParamMap);
    if (!publicId || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.reloadDetail(publicId);
  }

  private reloadDetail(publicId: string): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      detail: this.api.getByPublicId(publicId).pipe(
        catchError((err) => {
          this.error.set(this.resolveError(err));
          return of(null);
        }),
      ),
      navigation: this.api.getNavigation(publicId, this.listContext).pipe(catchError(() => of(null))),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ detail, navigation }) => {
        this.detail.set(detail);
        this.previousPublicId.set(navigation?.previousPublicId ?? null);
        this.nextPublicId.set(navigation?.nextPublicId ?? null);
        const posted = this.route.snapshot.queryParamMap.get('posted');
        if (posted === '1' && detail) {
          this.success.set(this.i18n.translate('salesInvoiceDetail.postSuccess'));
        }
      });
  }

  private loadNavigation(publicId: string): void {
    this.api
      .getNavigation(publicId, this.listContext)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((navigation) => {
        this.previousPublicId.set(navigation?.previousPublicId ?? null);
        this.nextPublicId.set(navigation?.nextPublicId ?? null);
      });
  }

  private resolveError(err: unknown): string {
    return resolveSalesInvoiceError(err, this.i18n, 'salesInvoiceDetail.loadError');
  }
}
