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
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  DocumentStatus,
  type PurchaseRequestAttachmentDto,
  type PurchaseRequestDetailDto,
  type PurchaseRequestLineDto,
} from '../../../../core/purchases/purchase-request.model';
import {
  authHasPurchaseRequestApprovePermission,
  authHasPurchaseRequestEditPermission,
  authHasPurchaseRequestViewPermission,
} from '../../../../core/purchases/purchase-request-permissions';
import { PrintExportFacade } from '../../../../core/print-export/services/print-export-facade.service';
import { resolvePurchaseRequestError } from '../../../../core/purchases/purchase-request-error.util';
import { PurchaseRequestsService } from '../../../../core/purchases/purchase-requests.service';
import { buildPurchaseRequestPrintDocument } from '../purchase-request-print.util';
import {
  canConvertPurchaseRequest,
  canReviewPurchaseRequest,
  canSubmitPurchaseRequest,
  formatPurchaseRequestDate,
  formatPurchaseRequestDateTime,
  formatPurchaseRequestFileSize,
  purchaseRequestApprovalActionIcon,
  purchaseRequestApprovalActionLabelKey,
  purchaseRequestApprovalStatusLabelKey,
  purchaseRequestStatusBadgeClass,
  purchaseRequestStatusLabelKey,
} from '../purchase-request.util';
import { AppButtonComponent } from '../../../../shared/components';
import { AppDetailsPageComponent } from '../../../../shared/components';
import { AppStatusBadgeComponent } from '../../../../shared/components';

@Component({
  selector: 'app-purchase-request-detail',
  imports: [
    RouterLink,
    TranslatePipe,
    DecimalPipe,
    ReactiveFormsModule,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './purchase-request-detail.component.html',
  styleUrl: './purchase-request-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseRequestDetailComponent {
  @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;

  protected readonly DocumentStatus = DocumentStatus;
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PurchaseRequestsService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly printExport = inject(PrintExportFacade);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly uploadBusy = signal(false);
  protected readonly downloadBusyId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly message = createTransientMessageSignal();
  protected readonly detail = signal<PurchaseRequestDetailDto | null>(null);

  protected readonly reviewForm = this.fb.nonNullable.group({
    reviewNotes: [''],
  });

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  protected readonly formatDate = formatPurchaseRequestDate;
  protected readonly formatDateTime = formatPurchaseRequestDateTime;
  protected readonly formatFileSize = formatPurchaseRequestFileSize;
  protected readonly statusLabelKey = purchaseRequestStatusLabelKey;
  protected readonly statusBadgeClass = purchaseRequestStatusBadgeClass;
  protected readonly approvalStatusLabelKey = purchaseRequestApprovalStatusLabelKey;
  protected readonly approvalActionLabelKey = purchaseRequestApprovalActionLabelKey;
  protected readonly approvalActionIcon = purchaseRequestApprovalActionIcon;

  protected readonly pageTitle = computed(() => {
    const d = this.detail();
    return d
      ? `${this.i18n.translate('purchaseRequestDetail.pageTitle')} #${d.documentNo}`
      : this.i18n.translate('purchaseRequestDetail.pageTitle');
  });

  protected readonly pageDescription = computed(() => {
    const d = this.detail();
    return d ? this.branchName(d) : null;
  });

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseRequestViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasPurchaseRequestEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasPurchaseRequestApprovePermission(this.auth);
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  protected canSubmit(): boolean {
    const d = this.detail();
    return !!d && canSubmitPurchaseRequest(d.status) && this.hasEditPermission() && !this.actionBusy();
  }

  protected canReview(): boolean {
    const d = this.detail();
    return (
      !!d &&
      canReviewPurchaseRequest(d.status, d.approvalStatus) &&
      this.hasApprovePermission() &&
      !this.actionBusy()
    );
  }

  protected canConvert(): boolean {
    const d = this.detail();
    return (
      !!d &&
      canConvertPurchaseRequest(d.status, d.convertedPurchaseOrderPublicId) &&
      this.hasEditPermission() &&
      !this.actionBusy()
    );
  }

  protected canEditDraft(): boolean {
    const d = this.detail();
    return !!d && d.status === DocumentStatus.Draft && this.hasEditPermission();
  }

  protected canUploadAttachment(): boolean {
    const d = this.detail();
    if (!d || !this.hasEditPermission()) return false;
    return d.status === DocumentStatus.Draft || d.status === DocumentStatus.PendingApproval;
  }

  protected branchName(d: PurchaseRequestDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
  }

  protected warehouseName(d: PurchaseRequestDetailDto): string {
    return this.i18n.lang() === 'en' ? d.warehouseNameEn : d.warehouseNameAr;
  }

  protected supplierName(d: PurchaseRequestDetailDto): string {
    const ar = d.supplierNameAr?.trim();
    const en = d.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected costCenterName(d: PurchaseRequestDetailDto): string {
    const ctx = d.budgetContext;
    if (!ctx) return '—';
    const ar = ctx.costCenterNameAr?.trim();
    const en = ctx.costCenterNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || ctx.costCenterCode || '—';
    return ar || en || ctx.costCenterCode || '—';
  }

  protected lineProductName(line: PurchaseRequestLineDto): string {
    return this.i18n.lang() === 'en' ? line.productNameEn : line.productNameAr;
  }

  protected lineUnitName(line: PurchaseRequestLineDto): string {
    return this.i18n.lang() === 'en' ? line.unitNameEn : line.unitNameAr;
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/purchases/requests');
  }

  protected print(): void {
    const d = this.detail();
    if (!d) return;
    this.printExport.preview(buildPurchaseRequestPrintDocument(d, this.i18n), {
      resourceCode: 'purchases.purchase-request',
      fileName: `purchase-request-${d.documentNo}`,
      documentKind: 'purchase-request',
    });
  }

  protected submit(): void {
    const d = this.detail();
    if (!d || !this.canSubmit()) return;
    this.runAction(() => this.api.submit(d.publicId), 'purchaseRequestDetail.submitSuccess');
  }

  protected approve(): void {
    const d = this.detail();
    if (!d || !this.canReview()) return;
    const notes = this.reviewForm.controls.reviewNotes.value.trim() || null;
    this.runAction(() => this.api.review(d.publicId, true, notes), 'purchaseRequestDetail.approveSuccess');
  }

  protected reject(): void {
    const d = this.detail();
    if (!d || !this.canReview()) return;
    const notes = this.reviewForm.controls.reviewNotes.value.trim() || null;
    this.runAction(() => this.api.review(d.publicId, false, notes), 'purchaseRequestDetail.rejectSuccess');
  }

  protected convertToOrder(): void {
    const d = this.detail();
    if (!d || !this.canConvert()) return;
    this.actionBusy.set(true);
    this.error.set(null);
    this.api
      .convertToOrder(d.publicId, d.supplierPartnerPublicId ?? null)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (orderId) => {
          this.message.set(this.i18n.translate('purchaseRequestDetail.convertSuccess'));
          if (orderId?.trim()) {
            void this.router.navigate(['/app/purchases/orders', orderId]);
          } else {
            this.load();
          }
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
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

  protected download(att: PurchaseRequestAttachmentDto): void {
    const d = this.detail();
    if (!d) return;
    this.downloadBusyId.set(att.publicId);
    this.http
      .get(`purchases/requests/${encodeURIComponent(d.publicId)}/attachments/${encodeURIComponent(att.publicId)}`, {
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

  protected deleteAttachment(att: PurchaseRequestAttachmentDto): void {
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

  protected budgetUsedPercent(d: PurchaseRequestDetailDto): number {
    const ctx = d.budgetContext;
    if (!ctx?.annualBudget || ctx.annualBudget <= 0) return 0;
    if (ctx.utilizationPercent != null) {
      return Math.min(100, Math.round(ctx.utilizationPercent));
    }
    const used = (ctx.committedAmount ?? 0) + (ctx.actualAmount ?? 0) + d.netTotal;
    return Math.min(100, Math.round((used / ctx.annualBudget) * 100));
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
      .subscribe((detail) => {
        this.detail.set(detail);
        this.reviewForm.reset({ reviewNotes: detail?.reviewNotesAr ?? detail?.reviewNotesEn ?? '' });
      });
  }

  private runAction(action: () => ReturnType<PurchaseRequestsService['submit']>, successKey: string): void {
    this.actionBusy.set(true);
    this.error.set(null);
    action()
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.set(this.i18n.translate(successKey));
          this.load();
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    return resolvePurchaseRequestError(err, this.i18n, 'purchaseRequestDetail.loadError');
  }
}
