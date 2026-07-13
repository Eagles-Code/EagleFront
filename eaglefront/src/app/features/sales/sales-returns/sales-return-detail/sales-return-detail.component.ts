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
import { PrintExportFacade } from '../../../../core/print-export/services/print-export-facade.service';
import type { SalesReturnDetailDto, SalesReturnLineDto } from '../../../../core/sales/sales-return.model';
import { DocumentStatus } from '../../../../core/sales/sales-invoice.model';
import {
  authHasSalesReturnApprovePermission,
  authHasSalesReturnEditPermission,
  authHasSalesReturnPrintPermission,
  authHasSalesReturnViewPermission,
} from '../../../../core/sales/sales-return-permissions';
import { resolveSalesReturnError } from '../../../../core/sales/sales-return-error.util';
import { SalesReturnsService } from '../../../../core/sales/sales-returns.service';
import { buildSalesReturnPrintDocument } from '../sales-return-print.util';
import {
  canEditSalesReturn,
  canPostSalesReturn,
  displayReturnStatusBadgeClass,
  displayReturnStatusLabelKey,
  formatSalesReturnDate,
  reasonLabel,
} from '../sales-return.util';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-sales-return-detail',
  imports: [
    RouterLink,
    TranslatePipe,
    DecimalPipe,
    DocumentAttachmentsSectionComponent,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './sales-return-detail.component.html',
  styleUrls: [
    '../../_sales-badges.scss',
    './sales-return-detail.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesReturnDetailComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SalesReturnsService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<SalesReturnDetailDto | null>(null);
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
      ? `${this.i18n.translate('salesReturnDetail.pageTitle')} #${d.documentNo}`
      : this.i18n.translate('salesReturnDetail.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const d = this.detail();
    return d ? this.customerName(d) : null;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasSalesReturnViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasSalesReturnEditPermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasSalesReturnPrintPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasSalesReturnApprovePermission(this.auth);
  }

  protected canEdit(): boolean {
    const d = this.detail();
    return !!d && canEditSalesReturn(d.status) && this.hasEditPermission();
  }

  protected canPost(): boolean {
    const d = this.detail();
    return !!d && canPostSalesReturn(d.status) && this.hasApprovePermission();
  }

  protected statusLabel(d: SalesReturnDetailDto): string {
    return this.i18n.translate(displayReturnStatusLabelKey(d.status));
  }

  protected statusClass(d: SalesReturnDetailDto): string {
    return displayReturnStatusBadgeClass(d.status);
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  protected branchName(d: SalesReturnDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
  }

  protected warehouseName(d: SalesReturnDetailDto): string {
    return this.i18n.lang() === 'en' ? d.warehouseNameEn : d.warehouseNameAr;
  }

  protected customerName(d: SalesReturnDetailDto): string {
    const ar = d.customerNameAr?.trim();
    const en = d.customerNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected returnReason(d: SalesReturnDetailDto): string {
    return reasonLabel(d, this.i18n.lang());
  }

  protected lineProductName(line: SalesReturnLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitName(line: SalesReturnLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected formatDate(dateLike: string | null | undefined): string {
    return formatSalesReturnDate(dateLike, this.i18n.lang());
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/sales/returns');
  }

  protected print(): void {
    const d = this.detail();
    if (!d || !this.hasPrintPermission()) return;
    this.api
      .getPrint(d.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (printDto) => {
          this.printExport.preview(buildSalesReturnPrintDocument(printDto, this.i18n), {
            resourceCode: 'sales.return',
            fileName: `sales-return-${printDto.documentNo}`,
            documentKind: 'sales-return',
          });
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  protected goPost(): void {
    const d = this.detail();
    if (!d || !this.canPost()) return;
    void this.router.navigate(['/app/sales/returns', d.publicId, 'post']);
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
    return resolveSalesReturnError(err, this.i18n, 'salesReturnDetail.loadError');
  }
}
