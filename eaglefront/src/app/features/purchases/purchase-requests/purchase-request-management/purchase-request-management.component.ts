import { FormsModule } from '@angular/forms';
import { CurrencyAmountOnlyPipe } from '../../../../core/currency';
import { CurrencyAmountPipe } from '../../../../core/currency';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../../core/ui/app-pagination-nav.component';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { EMPTY, Subject, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  DocumentStatus,
  type DocumentStatusValue,
  type PurchaseRequestListItemDto,
} from '../../../../core/purchases/purchase-request.model';
import {
  authHasPurchaseRequestCreatePermission,
  authHasPurchaseRequestViewPermission,
} from '../../../../core/purchases/purchase-request-permissions';
import { PurchaseRequestsService } from '../../../../core/purchases/purchase-requests.service';
import type { PurchaseRequestsSummaryDto } from '../../../../core/purchases/purchase-request.model';
import { hasActiveDateFilter, normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';
import { resolvePurchaseRequestError } from '../../../../core/purchases/purchase-request-error.util';
import { BranchesService } from '../../../../core/branches/branches.service';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import { mapListRowsToDocument } from '../../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import { dateRangeToUtc } from '../../../../core/ui/management-summary.util';
import type { PurchaseRequestsSummaryQuery } from '../../../../core/purchases/purchase-request.model';
import {
  purchaseRequestStatusBadgeClass,
  purchaseRequestStatusLabelKey,
} from '../purchase-request.util';

@Component({
  selector: 'app-purchase-request-management',
  imports: [
    FormsModule,
    TranslatePipe, PrintExportToolbarComponent, DecimalPipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  
    CurrencyAmountPipe,
  
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './purchase-request-management.component.html',
  styleUrl: './purchase-request-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseRequestManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  protected readonly DocumentStatus = DocumentStatus;
  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseRequestsService);
  private readonly branchesApi = inject(BranchesService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'purchases.purchase-request';

  protected override get reportFileName(): string {
    return 'purchase-requests';
  }

  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly rows = signal<PurchaseRequestListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<PurchaseRequestsSummaryDto | null>(null);
  protected readonly branches = signal<BranchListItemDto[]>([]);

  protected readonly draftBranchId = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftSearch = signal('');
  protected readonly appliedBranchId = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedSearch = signal('');

  protected readonly hasActiveFilters = computed(
    () =>
      Boolean(this.appliedBranchId()?.trim()) ||
      Boolean(this.appliedSearch()?.trim()) ||
      hasActiveDateFilter(this.appliedFromDate(), this.appliedToDate()),
  );

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) return { from: 0, to: 0, idx, slice };
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.totalCount() / this.pageSize)));

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseRequestManagement.noPermission'), 'purchase-request-management-perm-0');
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          this.loading.set(true);
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: this.appliedBranchId() || null,
              search: this.appliedSearch() || null,
              fromUtc: this.appliedFromDate() ? `${this.appliedFromDate()}T00:00:00Z` : null,
              toUtc: this.appliedToDate() ? `${this.appliedToDate()}T23:59:59Z` : null,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.rows.set(res.items ?? []);
          this.totalCount.set(res.totalCount ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.error.set(resolvePurchaseRequestError(err, this.i18n, 'purchaseRequestManagement.loadError'));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseRequestViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasPurchaseRequestCreatePermission(this.auth);
  }

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected branchName(row: PurchaseRequestListItemDto): string {
    return this.i18n.lang() === 'en' ? row.branchNameEn : row.branchNameAr;
  }

  protected supplierName(row: PurchaseRequestListItemDto): string {
    const ar = row.supplierNameAr?.trim();
    const en = row.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected statusLabel(status: DocumentStatusValue): string {
    return this.i18n.translate(purchaseRequestStatusLabelKey(status));
  }

  protected statusClass(status: DocumentStatusValue): string {
    return purchaseRequestStatusBadgeClass(status);
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
    this.appliedBranchId.set(this.draftBranchId());
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.appliedSearch.set(this.draftSearch().trim());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected goPage(p: number): void {
    this.pageIndex.set(Math.max(0, p - 1));
    this.requestLoad();
  }

  protected formatDate(dateLike: string): string {
    if (!dateLike) return '—';
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) return '—';
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  protected createRequest(): void {
    if (!this.hasCreatePermission()) return;
    void this.router.navigate(['/app/purchases/requests/new']);
  }

  protected openRequest(row: PurchaseRequestListItemDto): void {
    void this.router.navigate(['/app/purchases/requests', row.publicId]);
  }

  protected editRequest(row: PurchaseRequestListItemDto): void {
    void this.router.navigate(['/app/purchases/requests', row.publicId, 'edit']);
  }

  protected canEdit(row: PurchaseRequestListItemDto): boolean {
    return row.status === DocumentStatus.Draft;
  }

  protected printList(): void {
    super.printReport();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const headers = ['DocumentNo', 'Date', 'Branch', 'Supplier', 'Total', 'Status'];
    return mapListRowsToDocument({
      title: this.i18n.translate('purchaseRequestManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.documentNo,
          r.requestDate,
          this.branchName(r),
          this.supplierName(r),
          `${r.netTotal} ${r.currencyCode}`,
          this.statusLabel(r.status),
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private buildSummaryQuery(): PurchaseRequestsSummaryQuery {
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return {
      branchPublicId: this.appliedBranchId() || null,
      fromUtc,
      toUtc,
    };
  }

  private refreshSummary(): void {
    this.api
      .getSummary(this.buildSummaryQuery())
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => this.summary.set(summary));
  }

  private ensureUserThenLoad(): void {
    this.branchesApi
      .listPaged({ pageNumber: 1, pageSize: 200 })
      .pipe(
        catchError(() =>
          of({ items: [] as BranchListItemDto[], pageNumber: 1, pageSize: 200, totalCount: 0, totalPages: 0 }),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((branches) => this.branches.set(branches.items ?? []));

    const u = this.auth.user();
    if (u?.permissions?.length) {
      this.requestLoad();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.requestLoad(),
      error: () => this.requestLoad(),
    });
  }

  private requestLoad(): void {
    if (!this.hasViewPermission()) return;
    this.listRequest.next();
    this.refreshSummary();
  }
}
