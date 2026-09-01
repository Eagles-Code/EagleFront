import { FormsModule } from '@angular/forms';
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
import type { PurchaseInvoiceListItemDto } from '../../../../core/purchases/purchase-invoice.model';
import type { PurchaseInvoicesSummaryDto } from '../../../../core/purchases/purchase-invoice.model';
import {
  authHasPurchaseInvoiceApprovePermission,
  authHasPurchaseInvoiceCreatePermission,
  authHasPurchaseInvoiceEditPermission,
  authHasPurchaseInvoiceViewPermission,
} from '../../../../core/purchases/purchase-invoice-permissions';
import { PurchaseInvoicesService } from '../../../../core/purchases/purchase-invoices.service';
import { resolvePurchaseInvoiceError } from '../../../../core/purchases/purchase-invoice-error.util';
import { BranchesService } from '../../../../core/branches/branches.service';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import { mapListRowsToDocument } from '../../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';
import type { PurchaseInvoicesSummaryQuery } from '../../../../core/purchases/purchase-invoice.model';
import {
  PURCHASE_INVOICE_STATUS_FILTERS,
  canEditPurchaseInvoice,
  canPostPurchaseInvoice,
  displayStatusBadgeClass,
  displayStatusLabelKey,
  formatCompactMoney,
  formatPurchaseInvoiceDate,
  listQueryFromStatusFilter,
  purchaseInvoiceStatusFilterKey,
  type PurchaseInvoiceStatusFilter,
} from '../purchase-invoice.util';

@Component({
  selector: 'app-purchase-invoice-management',
  imports: [
    FormsModule,
    TranslatePipe, PrintExportToolbarComponent, DecimalPipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  
    CurrencyAmountPipe,
  ],
  templateUrl: './purchase-invoice-management.component.html',
  styleUrl: './purchase-invoice-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseInvoiceManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  protected readonly statusFilters = PURCHASE_INVOICE_STATUS_FILTERS;

  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseInvoicesService);
  private readonly branchesApi = inject(BranchesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected override readonly resourceCode = 'purchases.invoice';

  protected override get reportFileName(): string {
    return 'purchase-invoices';
  }

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly actionBusyId = signal<string | null>(null);
  protected readonly rows = signal<PurchaseInvoiceListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<PurchaseInvoicesSummaryDto | null>(null);
  protected readonly branches = signal<BranchListItemDto[]>([]);

  protected readonly draftBranchId = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftSearch = signal('');
  protected readonly draftStatusFilter = signal<PurchaseInvoiceStatusFilter>('all');
  protected readonly appliedBranchId = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedSearch = signal('');
  protected readonly appliedStatusFilter = signal<PurchaseInvoiceStatusFilter>('all');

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
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseInvoiceManagement.noPermission'), 'purchase-invoice-management-perm-0');
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          this.loading.set(true);
          const filterQuery = listQueryFromStatusFilter(this.appliedStatusFilter());
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: this.appliedBranchId() || null,
              search: this.appliedSearch() || null,
              status: filterQuery.status,
              paymentStatus: filterQuery.paymentStatus,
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
          this.error.set(resolvePurchaseInvoiceError(err, this.i18n, 'purchaseInvoiceManagement.loadError'));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseInvoiceViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasPurchaseInvoiceCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasPurchaseInvoiceEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasPurchaseInvoiceApprovePermission(this.auth);
  }

  protected statusFilterKey = purchaseInvoiceStatusFilterKey;

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected supplierName(row: PurchaseInvoiceListItemDto): string {
    const ar = row.supplierNameAr?.trim();
    const en = row.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected statusLabel(row: PurchaseInvoiceListItemDto): string {
    return this.i18n.translate(displayStatusLabelKey(row));
  }

  protected statusClass(row: PurchaseInvoiceListItemDto): string {
    return displayStatusBadgeClass(row);
  }

  protected formatDate(dateLike: string | null | undefined): string {
    return formatPurchaseInvoiceDate(dateLike, this.i18n.lang());
  }

  protected formatSummaryMoney(value: number, currencyCode = ''): string {
    if (currencyCode) {
      return formatCompactMoney(value, currencyCode, this.i18n.lang());
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  protected setStatusFilter(filter: PurchaseInvoiceStatusFilter): void {
    this.draftStatusFilter.set(filter);
    this.appliedStatusFilter.set(filter);
    this.pageIndex.set(0);
    this.requestLoad();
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
    this.appliedStatusFilter.set(this.draftStatusFilter());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected goPage(p: number): void {
    this.pageIndex.set(Math.max(0, p - 1));
    this.requestLoad();
  }

  protected createInvoice(): void {
    if (!this.hasCreatePermission()) return;
    void this.router.navigate(['/app/purchases/invoices/new']);
  }

  protected openInvoice(row: PurchaseInvoiceListItemDto): void {
    void this.router.navigate(['/app/purchases/invoices', row.publicId]);
  }

  protected editInvoice(row: PurchaseInvoiceListItemDto): void {
    void this.router.navigate(['/app/purchases/invoices', row.publicId, 'edit']);
  }

  protected canEditRow(row: PurchaseInvoiceListItemDto): boolean {
    return canEditPurchaseInvoice(row.status) && this.hasEditPermission();
  }

  protected canPostRow(row: PurchaseInvoiceListItemDto): boolean {
    return canPostPurchaseInvoice(row.status) && this.hasApprovePermission();
  }

  protected postInvoice(row: PurchaseInvoiceListItemDto, event: Event): void {
    event.stopPropagation();
    void this.router.navigate(['/app/purchases/invoices', row.publicId]);
  }

  protected printList(): void {
    super.printReport();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const headers = [
      'DocumentNo',
      'SupplierInvoiceNo',
      'Date',
      'Supplier',
      'NetTotal',
      'Paid',
      'Status',
    ];
    return mapListRowsToDocument({
      title: this.i18n.translate('purchaseInvoiceManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.documentNo,
          r.supplierInvoiceNo ?? '—',
          r.invoiceDate,
          this.supplierName(r),
          `${r.netTotal} ${r.currencyCode}`,
          `${r.paidAmount} ${r.currencyCode}`,
          this.statusLabel(r),
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private buildSummaryQuery(): PurchaseInvoicesSummaryQuery {
    const filterQuery = listQueryFromStatusFilter(this.appliedStatusFilter());
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return {
      branchPublicId: this.appliedBranchId() || null,
      status: filterQuery.status,
      paymentStatus: filterQuery.paymentStatus,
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
