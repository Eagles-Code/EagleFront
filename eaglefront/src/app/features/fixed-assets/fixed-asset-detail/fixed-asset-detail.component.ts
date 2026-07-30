import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, of } from 'rxjs';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import { AuthService } from '../../../core/auth/auth.service';
import {
  DocumentAttachmentsSectionComponent,
} from '../../../core/document-attachment/document-attachments-section.component';
import type { DocumentAttachmentItem } from '../../../core/document-attachment/document-attachment.model';
import type {
  FixedAssetAttachmentDto,
  FixedAssetDetailDto,
} from '../../../core/fixed-assets/fixed-asset.model';
import {
  authHasFixedAssetsAssetApprovePermission,
  authHasFixedAssetsAssetEditPermission,
  authHasFixedAssetsAssetViewPermission,
  authHasFixedAssetsDisposalCreatePermission,
  authHasFixedAssetsTransferCreatePermission,
} from '../../../core/fixed-assets/fixed-assets-permissions';
import { FixedAssetsService } from '../../../core/fixed-assets/fixed-assets.service';
import type { TeardownOrderListItemDto } from '../../../core/mro/teardown-order.model';
import { TeardownOrdersService } from '../../../core/mro/teardown-orders.service';
import {
  formatTeardownDate,
  teardownOrderStatusBadgeClass,
  teardownOrderStatusLabel,
} from '../../mro/teardown-order.util';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  assetJournalEntryTypeLabelKey,
  canActivateFixedAsset,
  canDisposeFixedAsset,
  canEditFixedAsset,
  canTransferFixedAsset,
  needsAcquisitionJournalPosting,
  depreciationMethodWithYears,
  fixedAssetIcon,
  fixedAssetStatusBadgeClass,
  fixedAssetStatusLabelKey,
  formatFixedAssetDate,
  localizedName,
} from '../fixed-assets.util';

type DetailTab = 'info' | 'depreciation' | 'journals' | 'maintenance' | 'teardown' | 'attachments' | 'transfers';

@Component({
  selector: 'app-fixed-asset-detail',
  imports: [TranslatePipe, DocumentAttachmentsSectionComponent, RouterLink],
  templateUrl: './fixed-asset-detail.component.html',
  styleUrls: ['./fixed-asset-detail.component.scss', '../../mro/_mro-badges.scss'],
})
export class FixedAssetDetailComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(FixedAssetsService);
  private readonly teardownApi = inject(TeardownOrdersService);
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly uploadBusy = signal(false);
  protected readonly downloadBusyId = signal<string | null>(null);  protected readonly detail = signal<FixedAssetDetailDto | null>(null);
  protected readonly attachments = signal<FixedAssetAttachmentDto[]>([]);
  protected readonly teardownOrders = signal<TeardownOrderListItemDto[]>([]);
  protected readonly teardownLoading = signal(false);
  protected readonly activeTab = signal<DetailTab>('info');
  protected readonly menuOpen = signal(false);

  protected readonly publicId = computed(() => this.route.snapshot.paramMap.get('publicId') ?? '');

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('fixedAssets.common.noPermission'), 'fixed-asset-detail-perm-0');
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasFixedAssetsAssetViewPermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasFixedAssetsAssetEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasFixedAssetsAssetApprovePermission(this.auth);
  }

  protected hasTransferPermission(): boolean {
    return authHasFixedAssetsTransferCreatePermission(this.auth);
  }

  protected hasDisposePermission(): boolean {
    return authHasFixedAssetsDisposalCreatePermission(this.auth);
  }

  protected canEdit(d: FixedAssetDetailDto): boolean {
    return canEditFixedAsset(d.status) && this.hasEditPermission();
  }

  protected canActivate(d: FixedAssetDetailDto): boolean {
    return canActivateFixedAsset(d.status) && this.hasApprovePermission();
  }

  protected canTransfer(d: FixedAssetDetailDto): boolean {
    return canTransferFixedAsset(d.status) && this.hasTransferPermission();
  }

  protected canDispose(d: FixedAssetDetailDto): boolean {
    return canDisposeFixedAsset(d.status) && this.hasDisposePermission();
  }

  protected needsAcquisitionJournal(d: FixedAssetDetailDto): boolean {
    return needsAcquisitionJournalPosting(d.status, d.purchaseInvoicePublicId, d.journalEntries);
  }

  protected canPostAcquisitionJournal(d: FixedAssetDetailDto): boolean {
    return this.needsAcquisitionJournal(d) && this.hasApprovePermission();
  }

  protected displayName(d: FixedAssetDetailDto): string {
    return localizedName(this.i18n, d.nameAr, d.nameEn);
  }

  protected branchName(d: FixedAssetDetailDto): string {
    return this.i18n.lang() === 'en' ? d.branchNameEn : d.branchNameAr;
  }

  protected categoryName(d: FixedAssetDetailDto): string {
    return this.i18n.lang() === 'en' ? d.categoryNameEn : d.categoryNameAr;
  }

  protected supplierName(d: FixedAssetDetailDto): string {
    const name = this.i18n.lang() === 'en' ? d.supplierNameEn : d.supplierNameAr;
    const fallback = this.i18n.lang() === 'en' ? d.supplierNameAr : d.supplierNameEn;
    return name?.trim() || fallback?.trim() || '—';
  }

  protected locationLabel(d: FixedAssetDetailDto): string {
    const branch = this.branchName(d);
    const cc = this.i18n.lang() === 'en' ? d.costCenterNameEn : d.costCenterNameAr;
    return cc ? `${branch} — ${cc}` : branch;
  }

  protected assetIcon(d: FixedAssetDetailDto): string {
    return fixedAssetIcon(d);
  }

  protected depreciationMethodDisplay(d: FixedAssetDetailDto): string {
    return depreciationMethodWithYears(this.i18n, d.depreciationMethod, d.usefulLifeMonths);
  }

  protected journalTypeLabel = assetJournalEntryTypeLabelKey;

  protected formatDate = (v: string) => formatFixedAssetDate(this.i18n, v);
  protected formatMoney = (v: number) => this.currencyFormat.format(v);
  protected statusLabel = fixedAssetStatusLabelKey;
  protected statusClass = fixedAssetStatusBadgeClass;

  protected toggleMenu(event: Event): void {
    event.stopPropagation();
    this.menuOpen.update((open) => !open);
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }

  protected setTab(tab: DetailTab): void {
    this.activeTab.set(tab);
    if (tab === 'attachments') this.loadAttachments();
    if (tab === 'teardown') this.loadTeardownHistory();
  }

  protected editAsset(): void {
    void this.router.navigate(['/app/fixed-assets/register', this.publicId(), 'edit']);
  }

  protected transferAsset(): void {
    void this.router.navigate(['/app/fixed-assets/register', this.publicId(), 'transfer']);
  }

  protected disposeAsset(): void {
    void this.router.navigate(['/app/fixed-assets/register', this.publicId(), 'dispose']);
  }

  protected openPurchaseInvoice(publicId: string): void {
    void this.router.navigate(['/app/purchases/invoices', publicId]);
  }

  protected openJournalEntry(publicId: string): void {
    void this.router.navigate(['/app/journal-entries', publicId]);
  }

  protected openWorkOrder(publicId: string): void {
    void this.router.navigate(['/app/maintenance/work-orders', publicId]);
  }

  protected teardownStatusLabel = (status: TeardownOrderListItemDto['status']) =>
    teardownOrderStatusLabel(this.i18n, status);

  protected teardownStatusClass = teardownOrderStatusBadgeClass;

  protected formatTeardownOrderDate = (value: string) => formatTeardownDate(this.i18n, value);

  private loadTeardownHistory(): void {
    const serial = this.detail()?.serialNumber?.trim();
    if (!serial) {
      this.teardownOrders.set([]);
      return;
    }
    this.teardownLoading.set(true);
    this.teardownApi
      .listPaged({ pageNumber: 1, pageSize: 20, serialNo: serial })
      .pipe(
        finalize(() => this.teardownLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (page) => this.teardownOrders.set(page.items ?? []),
        error: () => this.teardownOrders.set([]),
      });
  }

  protected printAssetStatement(): void {
    window.print();
  }

  protected exportDepreciationCsv(d: FixedAssetDetailDto): void {
    const header = [
      this.i18n.translate('fixedAssets.assetDetail.depreciationPeriod'),
      this.i18n.translate('fixedAssets.depreciationRun.totalAmount'),
      this.i18n.translate('fixedAssets.common.accumulatedDepreciation'),
    ];
    const rows = d.depreciationHistory.map((line) => [
      `${this.formatDate(line.periodStart)} - ${this.formatDate(line.periodEnd)}`,
      String(line.amount),
      String(line.accumulatedAmountAfter),
    ]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${d.code}-depreciation.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  protected activateAsset(): void {
    const d = this.detail();
    if (!d || !this.canActivate(d)) return;
    this.actionBusy.set(true);
    this.api
      .activate(d.publicId, d.rowVersion)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected postAcquisitionJournal(): void {
    const d = this.detail();
    if (!d || !this.canPostAcquisitionJournal(d)) return;
    this.actionBusy.set(true);
    this.api
      .postAcquisitionJournal(d.publicId, d.rowVersion)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected attachmentItems(): DocumentAttachmentItem[] {
    return this.attachments().map((a) => ({
      publicId: a.publicId,
      fileName: a.fileName,
      fileSize: a.fileSize,
      uploadedAt: a.uploadedAt,
    }));
  }

  protected onUpload(file: File): void {
    const pid = this.publicId();
    if (!pid) return;
    this.uploadBusy.set(true);
    this.api
      .uploadAttachment(pid, file)
      .pipe(finalize(() => this.uploadBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadAttachments(),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected onDeleteAttachment(attachmentPublicId: string): void {
    const pid = this.publicId();
    if (!pid) return;
    this.api
      .deleteAttachment(pid, attachmentPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadAttachments(),
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  protected onDownloadAttachment(item: DocumentAttachmentItem): void {
    const pid = this.publicId();
    if (!pid) return;
    this.downloadBusyId.set(item.publicId);
    const url = this.api.attachmentDownloadUrl(pid, item.publicId);
    this.http
      .get(url, { responseType: 'blob' })
      .pipe(finalize(() => this.downloadBusyId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const objectUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objectUrl;
          a.download = item.fileName;
          a.click();
          URL.revokeObjectURL(objectUrl);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private load(): void {
    const pid = this.publicId();
    if (!pid || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);    forkJoin({
      detail: this.api.getByPublicId(pid),
      attachments: this.api.listAttachments(pid).pipe(catchError(() => of([] as FixedAssetAttachmentDto[]))),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, attachments }) => {
          this.detail.set({ ...detail, journalEntries: detail.journalEntries ?? [] });
          this.attachments.set(attachments);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private loadAttachments(): void {
    const pid = this.publicId();
    if (!pid) return;
    this.api
      .listAttachments(pid)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.attachments.set(list),
        error: () => this.attachments.set([]),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) return err.message;
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('fixedAssets.common.noPermission');
    }
    return this.i18n.translate('fixedAssets.common.actionError');
  }
}
