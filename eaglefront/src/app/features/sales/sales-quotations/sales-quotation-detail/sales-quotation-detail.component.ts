import {createToastErrorSignal, createTransientMessageSignal } from '../../../../core/ui/transient-message.util';
import { DecimalFormatPipe } from '../../../../core/currency';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { ProductsService } from '../../../../core/products/products.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  type SalesQuotationAttachmentDto,
  type SalesQuotationDetailDto,
  type SalesQuotationLineDto,
} from '../../../../core/sales/sales-quotation.model';
import {
  authHasSalesQuotationApprovePermission,
  authHasSalesQuotationEditPermission,
  authHasSalesQuotationPrintPermission,
  authHasSalesQuotationViewPermission,
} from '../../../../core/sales/sales-quotation-permissions';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import { resolveSalesQuotationError } from '../../../../core/sales/sales-quotation-error.util';
import { SalesQuotationsService } from '../../../../core/sales/sales-quotations.service';
import { buildSalesQuotationPrintDocument, loadQuotationProductLogos } from '../sales-quotation-print.util';
import { productLogoSrc } from '../../../products/product.util';
import {
  canCancelSalesQuotation,
  canEditSalesQuotation,
  canPostSalesQuotation,
  formatQuotationDate,
  formatQuotationFileSize,
  quotationTermsText,
} from '../sales-quotation.util';

@Component({
  selector: 'app-sales-quotation-detail',
  imports: [RouterLink, TranslatePipe, DecimalPipe, PrintExportToolbarComponent,
    DecimalFormatPipe,
  ],
  templateUrl: './sales-quotation-detail.component.html',
  styleUrl: './sales-quotation-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesQuotationDetailComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SalesQuotationsService);
  private readonly productsApi = inject(ProductsService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'sales.quotation';
  protected override readonly printDocumentKind = 'sales-quotation';

  protected override get reportFileName(): string {
    const no = this.detail()?.documentNo;
    return no ? `sales-quotation-${no}` : 'sales-quotation';
  }

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly uploadBusy = signal(false);
  protected readonly downloadBusyId = signal<string | null>(null);  protected readonly message = createTransientMessageSignal();
  protected readonly detail = signal<SalesQuotationDetailDto | null>(null);
  protected readonly productLogos = signal<Record<string, string | null>>({});

  private pendingPrint = false;

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('salesQuotationManagement.noPermission'), 'sales-quotation-detail-perm-0');
      }
    });

    super();
    const nav = this.router.getCurrentNavigation();
    this.pendingPrint = nav?.extras?.state?.['print'] === true;
    afterNextRender(() => this.ensureDefaultTemplate());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasSalesQuotationViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasSalesQuotationEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasSalesQuotationApprovePermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasSalesQuotationPrintPermission(this.auth);
  }

  protected canEdit(): boolean {
    const d = this.detail();
    return !!d && canEditSalesQuotation(d.status) && this.hasEditPermission();
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostSalesQuotation(d.status) && this.hasApprovePermission() && !this.actionBusy();
  }

  protected canCancel(): boolean {
    const d = this.detail();
    return !!d && canCancelSalesQuotation(d.status) && this.hasEditPermission() && !this.actionBusy();
  }

  protected canUploadAttachment(): boolean {
    const d = this.detail();
    return !!d && canEditSalesQuotation(d.status) && this.hasEditPermission();
  }

  protected branchName(d: SalesQuotationDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
  }

  protected warehouseName(d: SalesQuotationDetailDto): string {
    return this.i18n.lang() === 'en' ? d.warehouseNameEn : d.warehouseNameAr;
  }

  protected customerName(d: SalesQuotationDetailDto): string {
    const ar = d.customerNameAr?.trim();
    const en = d.customerNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected lineProductName(line: SalesQuotationLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineLogoSrc(line: SalesQuotationLineDto): string | null {
    return productLogoSrc(this.productLogos()[line.productPublicId]);
  }

  protected formatDate(dateLike: string | null | undefined): string {
    return formatQuotationDate(dateLike, this.i18n.lang());
  }

  protected quotationTerms(d: SalesQuotationDetailDto): string {
    return quotationTermsText(d.notesAr, d.notesEn, this.i18n.lang());
  }

  protected formatFileSize = formatQuotationFileSize;

  protected back(): void {
    void this.router.navigateByUrl('/app/sales/quotations');
  }

  protected print(): void {
    const d = this.detail();
    if (!d || !this.hasPrintPermission()) return;
    super.printReport();
  }

  protected override exportPdf(): void {
    if (!this.detail()) return;
    super.exportPdf();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    return buildSalesQuotationPrintDocument(this.detail()!, this.i18n, {
      productLogos: this.productLogos(),
    });
  }

  protected convertToInvoice(): void {
    const d = this.detail();
    if (!d || this.actionBusy()) return;
    const lines = d.lines
      .map((l) => ({
        quotationLinePublicId: l.publicId,
        qty: Math.max(0, l.qty - (l.convertedQty ?? 0)),
      }))
      .filter((l) => l.qty > 0);
    if (!lines.length) {
      this.error.set(this.i18n.translate('salesQuotationDetail.nothingToConvert'));
      return;
    }
    this.actionBusy.set(true);
    this.api
      .convertToInvoice(d.publicId, lines)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.actionBusy.set(false)),
        catchError((err) => {
          this.error.set(resolveSalesQuotationError(err, this.i18n, 'salesQuotationDetail.loadError'));
          return of(null);
        }),
      )
      .subscribe((invoiceId) => {
        if (!invoiceId) return;
        void this.router.navigate(['/app/sales/invoices', invoiceId, 'edit']);
      });
  }

  protected post(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;
    this.runAction(() => this.api.post(d.publicId), 'salesQuotationDetail.postSuccess', true);
  }

  protected cancelQuotation(): void {
    const d = this.detail();
    if (!d || !this.canCancel()) return;
    this.runAction(() => this.api.cancel(d.publicId), 'salesQuotationDetail.cancelSuccess');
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

    this.uploadBusy.set(true);    this.api
      .uploadAttachment(d.publicId, file, file.name)
      .pipe(finalize(() => this.uploadBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected download(att: SalesQuotationAttachmentDto): void {
    const d = this.detail();
    if (!d) return;
    this.downloadBusyId.set(att.publicId);
    this.http
      .get(`sales/quotations/${encodeURIComponent(d.publicId)}/attachments/${encodeURIComponent(att.publicId)}`, {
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

  protected deleteAttachment(att: SalesQuotationAttachmentDto): void {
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
      .subscribe((detail) => {
        this.detail.set(detail);
        const shouldPrint = (options?.printAfter || this.pendingPrint) && detail;
        this.pendingPrint = false;

        if (!detail) {
          this.productLogos.set({});
          return;
        }

        loadQuotationProductLogos(
          this.productsApi,
          detail.lines.map((line) => line.productPublicId),
        )
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe((logos) => {
            this.productLogos.set(logos);
            if (shouldPrint && this.hasPrintPermission()) {
              this.print();
            }
          });
      });
  }

  private runAction(
    action: () => ReturnType<SalesQuotationsService['post']>,
    successKey: string,
    printAfter = false,
  ): void {
    this.actionBusy.set(true);    action()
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
    return resolveSalesQuotationError(err, this.i18n, 'salesQuotationDetail.loadError');
  }
}
