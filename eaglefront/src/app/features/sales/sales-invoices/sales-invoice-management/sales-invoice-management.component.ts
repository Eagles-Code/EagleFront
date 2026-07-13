import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  takeUntilDestroyed,
} from '@angular/core/rxjs-interop';
import {
  Router,
} from '@angular/router';
import {
  DecimalPipe,
} from '@angular/common';
import {
  EMPTY,
  Subject,
  forkJoin,
  of,
} from 'rxjs';
import {
  catchError,
  finalize,
  switchMap,
} from 'rxjs/operators';
import {
  AuthService,
} from '../../../../core/auth/auth.service';
import {
  TranslatePipe,
} from '../../../../core/i18n/translate.pipe';
import type { SalesInvoiceListItemDto } from '../../../../core/sales/sales-invoice.model';
import type { SalesInvoicesSummaryDto } from '../../../../core/sales/sales-invoice.model';
import {
  authHasSalesInvoiceApprovePermission,
  authHasSalesInvoiceCreatePermission,
  authHasSalesInvoiceEditPermission,
  authHasSalesInvoiceViewPermission,
} from '../../../../core/sales/sales-invoice-permissions';
import {
  SalesInvoicesService,
} from '../../../../core/sales/sales-invoices.service';
import {
  resolveSalesInvoiceError,
} from '../../../../core/sales/sales-invoice-error.util';
import {
  BranchesService,
} from '../../../../core/branches/branches.service';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import {
  mapListRowsToDocument,
} from '../../../../core/print-export/mappers/list-rows.mapper';
import {
  PrintExportToolbarComponent,
} from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import {
  BaseReportComponent,
} from '../../../../core/reporting/base-report.component';
import {
  AppButtonComponent,
  AppIconButtonComponent,
  AppListPageComponent,
  AppStatisticCardComponent,
  AppStatusBadgeComponent,
  AppConfirmDialogComponent,
  AppTableActionsDirective,
  AppTableCellDirective,
  AppTableComponent,
  type AppTableColumn,
  type AppTableLazyEvent,
} from '../../../../shared/components';
import {
  appTableLazyToPageQuery,
} from '../../../../shared/utils/app-table-lazy.util';
import {
  SALES_INVOICE_STATUS_FILTERS,
  canEditSalesInvoice,
  canPostSalesInvoice,
  customerInitials,
  displayStatusBadgeClass,
  displayStatusLabelKey,
  formatCompactMoney,
  formatSalesInvoiceDate,
  listQueryFromStatusFilter,
  salesInvoiceListContextQueryParams,
  salesInvoiceStatusFilterKey,
  todayLocalDateIso,
  type SalesInvoiceStatusFilter,
} from '../sales-invoice.util';

@Component({
  selector: 'app-sales-invoice-management',
  imports: [
    TranslatePipe,
    PrintExportToolbarComponent,
    DecimalPipe,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
    AppButtonComponent,
    AppIconButtonComponent,
    AppListPageComponent,
    AppStatisticCardComponent,
    AppStatusBadgeComponent,
    AppConfirmDialogComponent,
  ],
  templateUrl: './sales-invoice-management.component.html',
  styleUrls: [
    '../../_sales-badges.scss',
    './sales-invoice-management.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesInvoiceManagementComponent extends BaseReportComponent {
  protected readonly statusFilters = SALES_INVOICE_STATUS_FILTERS;

  private readonly auth = inject(AuthService);
  private readonly api = inject(SalesInvoicesService);
  private readonly branchesApi = inject(BranchesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 10,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };


  protected override readonly resourceCode = 'sales.invoice';
  protected override readonly printDocumentKind = 'sales-invoice';

  protected override get reportFileName(): string {
    return 'sales-invoices';
  }
protected readonly loading = signal(false);
  protected readonly batchPosting = signal(false);
  protected readonly confirmVisible = signal(false);
  protected readonly confirmMessage = signal('');
  private pendingBatchIds: string[] = [];
  protected readonly error = signal<string | null>(null);
  protected readonly success = signal<string | null>(null);
  protected readonly rows = signal<SalesInvoiceListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<SalesInvoicesSummaryDto | null>(null);
  protected readonly branches = signal<BranchListItemDto[]>([]);

  protected readonly draftBranchId = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftStatusFilter = signal<SalesInvoiceStatusFilter>('all');
  protected readonly appliedBranchId = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedStatusFilter = signal<SalesInvoiceStatusFilter>('all');
protected readonly postableOnPage = computed(() =>
    this.rows().filter((row) => this.canPostRow(row)),
  );
protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'documentNo', header: this.i18n.translate('salesInvoiceManagement.colDocumentNo'), minWidth: '8rem' },
    { field: 'invoiceDate', header: this.i18n.translate('salesInvoiceManagement.colInvoiceDate'), minWidth: '8rem' },
    { field: 'customer', header: this.i18n.translate('salesInvoiceManagement.colCustomer'), minWidth: '12rem' },
    { field: 'netTotal', header: this.i18n.translate('salesInvoiceManagement.colNetTotal'), minWidth: '8rem', align: 'end' },
    { field: 'paidAmount', header: this.i18n.translate('salesInvoiceManagement.colPaidAmount'), minWidth: '8rem', align: 'end' },
    { field: 'remaining', header: this.i18n.translate('salesInvoiceManagement.colRemaining'), minWidth: '8rem', align: 'end' },
    { field: 'status', header: this.i18n.translate('salesInvoiceManagement.colStatus'), minWidth: '8rem' },
  ]);

  constructor() {
    super();
    this.listRequest
      .pipe(
        switchMap((event) => {
          if (!this.hasViewPermission()) return EMPTY;
          this.loading.set(true);
          this.error.set(null);
          this.lastLazy = event;
          const page = appTableLazyToPageQuery(event);
          const filterQuery = listQueryFromStatusFilter(this.appliedStatusFilter());
          return this.api
            .listPaged({
              pageNumber: page.pageNumber,
              pageSize: page.pageSize,
              branchPublicId: this.appliedBranchId() || null,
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
          this.error.set(resolveSalesInvoiceError(err, this.i18n, 'salesInvoiceManagement.loadError'));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasSalesInvoiceViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasSalesInvoiceCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasSalesInvoiceEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasSalesInvoiceApprovePermission(this.auth);
  }

  protected statusFilterKey = salesInvoiceStatusFilterKey;

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected customerName(row: SalesInvoiceListItemDto): string {
    const ar = row.customerNameAr?.trim();
    const en = row.customerNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected customerAvatarInitials(row: SalesInvoiceListItemDto): string {
    return customerInitials(row.customerNameAr, row.customerNameEn, this.i18n.lang());
  }

  protected statusLabel(row: SalesInvoiceListItemDto): string {
    return this.i18n.translate(displayStatusLabelKey(row));
  }

  protected statusClass(row: SalesInvoiceListItemDto): string {
    return displayStatusBadgeClass(row);
  }

  protected formatDate(dateLike: string | null | undefined): string {
    return formatSalesInvoiceDate(dateLike, this.i18n.lang());
  }

  protected formatSummaryMoney(value: number, currencyCode = ''): string {
    if (currencyCode) {
      return formatCompactMoney(value, currencyCode, this.i18n.lang());
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  protected remainingAmount(row: SalesInvoiceListItemDto): number {
    return Math.max(0, row.netTotal - row.paidAmount);
  }

  protected setStatusFilter(filter: SalesInvoiceStatusFilter): void {
    this.draftStatusFilter.set(filter);
    this.appliedStatusFilter.set(filter);
    this.reloadFirstPage();
  }

  protected applyFilters(): void {
    this.appliedBranchId.set(this.draftBranchId());
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.appliedStatusFilter.set(this.draftStatusFilter());
    this.reloadFirstPage();
  }
protected createInvoice(): void {
    if (!this.hasCreatePermission()) return;
    void this.router.navigate(['/app/sales/invoices/new']);
  }

  protected openInvoice(row: SalesInvoiceListItemDto): void {
    void this.router.navigate(['/app/sales/invoices', row.publicId], {
      queryParams: this.currentListContextParams(),
    });
  }

  protected editInvoice(row: SalesInvoiceListItemDto, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/app/sales/invoices', row.publicId, 'edit']);
  }

  protected postInvoice(row: SalesInvoiceListItemDto, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/app/sales/invoices', row.publicId, 'post']);
  }

  protected canEditRow(row: SalesInvoiceListItemDto): boolean {
    return canEditSalesInvoice(row.status) && this.hasEditPermission();
  }

  protected canPostRow(row: SalesInvoiceListItemDto): boolean {
    return canPostSalesInvoice(row.status) && this.hasApprovePermission();
  }

  protected approveVisibleDrafts(): void {
    const targets = this.postableOnPage();
    if (!targets.length || this.batchPosting()) return;
    this.pendingBatchIds = targets.map((r) => r.publicId);
    this.confirmMessage.set(this.i18n.translate('salesInvoiceManagement.confirmApproveVisible', { count: targets.length }));
    this.confirmVisible.set(true);
  }

  protected approveTodayDrafts(): void {
    if (this.batchPosting()) return;
    const today = todayLocalDateIso();
    const filterQuery = listQueryFromStatusFilter('draft');
    this.batchPosting.set(true);
    this.error.set(null);
    this.success.set(null);
    this.api
      .listAllMatching({
        branchPublicId: this.appliedBranchId() || null,
        status: filterQuery.status,
        paymentStatus: filterQuery.paymentStatus,
        fromUtc: `${today}T00:00:00Z`,
        toUtc: `${today}T23:59:59Z`,
      })
      .pipe(
        switchMap((items) => {
          const ids = items.filter((row) => canPostSalesInvoice(row.status)).map((r) => r.publicId);
          if (!ids.length) {
            this.success.set(this.i18n.translate('salesInvoiceManagement.batchApproveNone'));
            return of({ succeeded: [], failed: [] });
          }
          this.pendingBatchIds = ids;
          this.confirmMessage.set(this.i18n.translate('salesInvoiceManagement.confirmApproveToday', { count: ids.length }));
          this.confirmVisible.set(true);
          return of({ succeeded: [], failed: [] });
        }),
        finalize(() => this.batchPosting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.applyBatchResult(result);
        this.requestLoad();
      });
  }

  protected executeBatchApprove(): void {
    const ids = this.pendingBatchIds;
    this.confirmVisible.set(false);
    this.pendingBatchIds = [];
    if (!ids.length) return;
    this.runBatchPost(ids);
  }

  private runBatchPost(publicIds: string[]): void {
    this.batchPosting.set(true);
    this.error.set(null);
    this.success.set(null);
    this.api
      .postDraftsSequential(publicIds)
      .pipe(
        finalize(() => this.batchPosting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.applyBatchResult(result);
        this.requestLoad();
      });
  }

  private applyBatchResult(result: {
    succeeded: string[];
    failed: { publicId: string; error: unknown }[];
  }): void {
    if (result.succeeded.length > 0) {
      this.success.set(
        this.i18n.translate('salesInvoiceManagement.batchApproveSuccess', {
          count: result.succeeded.length,
        }),
      );
    }
    if (result.failed.length > 0) {
      const first = resolveSalesInvoiceError(
        result.failed[0].error,
        this.i18n,
        'salesInvoiceManagement.batchApproveFailed',
      );
      this.error.set(
        this.i18n.translate('salesInvoiceManagement.batchApprovePartial', {
          failed: result.failed.length,
          message: first,
        }),
      );
    } else if (result.succeeded.length === 0 && !this.success()) {
      this.success.set(this.i18n.translate('salesInvoiceManagement.batchApproveNone'));
    }
  }

  private currentListContextParams(): Record<string, string> {
    return salesInvoiceListContextQueryParams(
      this.appliedBranchId(),
      this.appliedFromDate(),
      this.appliedToDate(),
      this.appliedStatusFilter(),
    );
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('paid') || className.includes('posted') || className.includes('active') || className.includes('complete') || className.includes('approved')) return 'success';
    if (className.includes('partial') || className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('cancel') || className.includes('void') || className.includes('reject') || className.includes('inactive')) return 'danger';
    if (className.includes('unknown') || className.includes('closed')) return 'secondary';
    return 'info';
  }

  protected printList(): void {
    super.printReport();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const headers = ['DocumentNo', 'Date', 'Customer', 'NetTotal', 'Paid', 'Status'];
    return mapListRowsToDocument({
      title: this.i18n.translate('salesInvoiceManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.documentNo,
          r.invoiceDate,
          this.customerName(r),
          `${r.netTotal} ${r.currencyCode}`,
          `${r.paidAmount} ${r.currencyCode}`,
          this.statusLabel(r),
        ],
      })),
      locale: this.i18n.lang(),
      documentKind: 'sales-invoice',
    });
  }

  private refreshSummary(): void {
    this.api
      .getSummary()
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => this.summary.set(summary));
  }

  private ensureUserThenLoad(): void {
    forkJoin({
      branches: this.branchesApi.listPaged({ pageNumber: 1, pageSize: 200 }).pipe(
        catchError(() =>
          of({ items: [] as BranchListItemDto[], pageNumber: 1, pageSize: 200, totalCount: 0, totalPages: 0 }),
        ),
      ),
      summary: this.api.getSummary().pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ branches, summary }) => {
        this.branches.set(branches.items ?? []);
        this.summary.set(summary);
      });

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

  protected onLazyLoad(event: AppTableLazyEvent): void {
    this.listRequest.next(event);
  }

  private reloadFirstPage(): void {
    this.listRequest.next({ ...this.lastLazy, first: 0 });
  }

  private requestLoad(): void {
    if (!this.hasViewPermission()) return;
    this.listRequest.next(this.lastLazy);
    this.refreshSummary();
  }
}
