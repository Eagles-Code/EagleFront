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
  RouterLink,
} from '@angular/router';
import {
  DecimalPipe,
} from '@angular/common';
import {
  EMPTY,
  Subject,
  debounceTime,
  forkJoin,
  of,
} from 'rxjs';
import {
  catchError,
  finalize,
  map,
  switchMap,
} from 'rxjs/operators';
import {
  AuthService,
} from '../../../../core/auth/auth.service';
import {
  TranslatePipe,
} from '../../../../core/i18n/translate.pipe';
import type { PartnerListItemDto } from '../../../../core/models/partner.model';
import {
  PartnerType,
} from '../../../../core/models/partner.model';
import {
  PartnersService,
} from '../../../../core/partners/partners.service';
import type { SalesReturnListItemDto } from '../../../../core/sales/sales-return.model';
import type { SalesReturnsSummaryDto } from '../../../../core/sales/sales-return.model';
import {
  authHasSalesReturnCreatePermission,
  authHasSalesReturnDeletePermission,
  authHasSalesReturnEditPermission,
  authHasSalesReturnPrintPermission,
  authHasSalesReturnViewPermission,
} from '../../../../core/sales/sales-return-permissions';
import {
  SalesReturnsService,
} from '../../../../core/sales/sales-returns.service';
import {
  resolveSalesReturnError,
} from '../../../../core/sales/sales-return-error.util';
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
  AppDeleteDialogComponent,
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
  buildSalesReturnPrintDocument,
} from '../sales-return-print.util';
import {
  SALES_RETURN_STATUS_FILTERS,
  canDeleteSalesReturn,
  canEditSalesReturn,
  customerInitials,
  displayReturnStatusBadgeClass,
  displayReturnStatusLabelKey,
  formatSalesReturnDate,
  listQueryFromReturnStatusFilter,
  reasonBreakdownLabel,
  reasonLabel,
  salesReturnStatusFilterKey,
  type SalesReturnStatusFilter,
} from '../sales-return.util';

const CUSTOMER_SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-sales-return-management',
  imports: [
    TranslatePipe,
    PrintExportToolbarComponent,
    DecimalPipe,
    RouterLink,
    AppTableComponent,
    AppTableCellDirective,
    AppTableActionsDirective,
    AppButtonComponent,
    AppIconButtonComponent,
    AppListPageComponent,
    AppStatisticCardComponent,
    AppStatusBadgeComponent,
    AppDeleteDialogComponent,
  ],
  templateUrl: './sales-return-management.component.html',
  styleUrls: [
    '../../_sales-badges.scss',
    './sales-return-management.component.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesReturnManagementComponent extends BaseReportComponent {
  protected readonly statusFilters = SALES_RETURN_STATUS_FILTERS;

  private readonly auth = inject(AuthService);
  private readonly api = inject(SalesReturnsService);
  private readonly partnersApi = inject(PartnersService);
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

  private readonly customerSearchRequest = new Subject<string>();

  protected override readonly resourceCode = 'sales.return';
  protected override readonly printDocumentKind = 'sales-return';

  protected override get reportFileName(): string {
    return 'sales-returns';
  }
protected readonly loading = signal(false);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<SalesReturnListItemDto | null>(null);
  protected readonly deleteEntityLabel = computed(() => this.pendingDelete()?.documentNo ?? '');
  protected readonly printBusyId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<SalesReturnListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<SalesReturnsSummaryDto | null>(null);

  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftStatusFilter = signal<SalesReturnStatusFilter>('all');
  protected readonly draftCustomerSearch = signal('');
  protected readonly draftCustomerId = signal('');
  protected readonly customerPickerOpen = signal(false);
  protected readonly customerOptions = signal<PartnerListItemDto[]>([]);
  protected readonly customerSearchLoading = signal(false);

  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedStatusFilter = signal<SalesReturnStatusFilter>('all');
  protected readonly appliedCustomerId = signal('');
protected readonly reasonBreakdown = computed(() => this.summary()?.reasonBreakdown ?? []);

  protected readonly maxReasonValue = computed(() => {
    const items = this.reasonBreakdown();
    if (items.length === 0) return 1;
    return Math.max(...items.map((r) => r.totalNetValue), 1);
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'documentNo', header: this.i18n.translate('salesReturnManagement.colReturnNo'), minWidth: '8rem' },
    { field: 'invoiceRef', header: this.i18n.translate('salesReturnManagement.colInvoiceRef'), minWidth: '8rem' },
    { field: 'customer', header: this.i18n.translate('salesReturnManagement.colCustomer'), minWidth: '12rem' },
    { field: 'returnDate', header: this.i18n.translate('salesReturnManagement.colDate'), minWidth: '8rem' },
    { field: 'reason', header: this.i18n.translate('salesReturnManagement.colReason'), minWidth: '10rem' },
    { field: 'refundAmount', header: this.i18n.translate('salesReturnManagement.colAmount'), minWidth: '8rem', align: 'end' },
    { field: 'status', header: this.i18n.translate('salesReturnManagement.colStatus'), minWidth: '8rem' },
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
          return this.api
            .listPaged({
              pageNumber: page.pageNumber,
              pageSize: page.pageSize,
              customerPartnerPublicId: this.appliedCustomerId() || undefined,
              status: listQueryFromReturnStatusFilter(this.appliedStatusFilter()) ?? undefined,
              fromUtc: this.appliedFromDate() ? `${this.appliedFromDate()}T00:00:00Z` : undefined,
              toUtc: this.appliedToDate() ? `${this.appliedToDate()}T23:59:59Z` : undefined,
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
          this.error.set(resolveSalesReturnError(err, this.i18n, 'salesReturnManagement.loadError'));
        },
      });

    this.customerSearchRequest
      .pipe(
        debounceTime(CUSTOMER_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.customerOptions.set([]);
            return EMPTY;
          }
          this.customerSearchLoading.set(true);
          return this.partnersApi
            .listPaged({
              pageNumber: 1,
              pageSize: 25,
              search: trimmed,
              partnerType: PartnerType.Customer,
              includeInactive: false,
            })
            .pipe(
              map((page) => page.items ?? []),
              catchError(() => of([] as PartnerListItemDto[])),
              finalize(() => this.customerSearchLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.customerOptions.set(items));

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasSalesReturnViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasSalesReturnCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasSalesReturnEditPermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasSalesReturnDeletePermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasSalesReturnPrintPermission(this.auth);
  }

  protected statusFilterKey = salesReturnStatusFilterKey;

  protected customerName(row: SalesReturnListItemDto): string {
    const ar = row.customerNameAr?.trim();
    const en = row.customerNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected customerAvatarInitials(row: SalesReturnListItemDto): string {
    return customerInitials(row.customerNameAr, row.customerNameEn, this.i18n.lang());
  }

  protected returnReason(row: SalesReturnListItemDto): string {
    return reasonLabel(row, this.i18n.lang());
  }

  protected breakdownLabel = reasonBreakdownLabel;

  protected statusLabel(row: SalesReturnListItemDto): string {
    return this.i18n.translate(displayReturnStatusLabelKey(row.status));
  }

  protected statusClass(row: SalesReturnListItemDto): string {
    return displayReturnStatusBadgeClass(row.status);
  }

  protected formatDate(dateLike: string | null | undefined): string {
    return formatSalesReturnDate(dateLike, this.i18n.lang());
  }

  protected reasonBarWidth(percent: number): string {
    return `${Math.max(0, Math.min(100, percent))}%`;
  }

  protected onCustomerSearchInput(value: string): void {
    this.draftCustomerSearch.set(value);
    this.draftCustomerId.set('');
    this.customerPickerOpen.set(true);
    this.customerSearchRequest.next(value);
  }

  protected selectCustomer(p: PartnerListItemDto): void {
    this.draftCustomerId.set(p.publicId);
    this.draftCustomerSearch.set(this.customerOptionLabel(p));
    this.customerPickerOpen.set(false);
  }

  protected clearCustomer(): void {
    this.draftCustomerId.set('');
    this.draftCustomerSearch.set('');
    this.customerOptions.set([]);
  }

  protected customerOptionLabel(p: PartnerListItemDto): string {
    return this.i18n.lang() === 'en' ? p.nameEn || p.nameAr : p.nameAr || p.nameEn;
  }

  protected setStatusFilter(filter: SalesReturnStatusFilter): void {
    this.draftStatusFilter.set(filter);
    this.appliedStatusFilter.set(filter);
    this.reloadFirstPage();
  }

  protected applyFilters(): void {
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.appliedStatusFilter.set(this.draftStatusFilter());
    this.appliedCustomerId.set(this.draftCustomerId());
    this.reloadFirstPage();
  }
protected createReturn(): void {
    if (!this.hasCreatePermission()) return;
    void this.router.navigate(['/app/sales/returns/new']);
  }

  protected openReturn(row: SalesReturnListItemDto): void {
    void this.router.navigate(['/app/sales/returns', row.publicId]);
  }

  protected editReturn(row: SalesReturnListItemDto, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/app/sales/returns', row.publicId, 'edit']);
  }

  protected canEditRow(row: SalesReturnListItemDto): boolean {
    return canEditSalesReturn(row.status) && this.hasEditPermission();
  }

  protected canDeleteRow(row: SalesReturnListItemDto): boolean {
    return canDeleteSalesReturn(row.status) && this.hasDeletePermission();
  }

  protected deleteReturn(row: SalesReturnListItemDto, event?: Event): void {
    event?.stopPropagation();
    if (!this.canDeleteRow(row)) return;
    this.pendingDelete.set(row);
    this.deleteVisible.set(true);
  }

  protected executeDelete(): void {
    const row = this.pendingDelete();
    if (!row || !this.canDeleteRow(row)) return;
    this.deletingId.set(row.publicId);
    this.error.set(null);
    this.api
      .cancel(row.publicId)
      .pipe(finalize(() => {
        this.deletingId.set(null);
        this.deleteVisible.set(false);
        this.pendingDelete.set(null);
      }))
      .subscribe({
        next: () => this.requestLoad(),
        error: (err) =>
          this.error.set(resolveSalesReturnError(err, this.i18n, 'salesReturnManagement.actionError')),
      });
  }

  protected printRow(row: SalesReturnListItemDto, event?: Event): void {
    event?.stopPropagation();
    if (!this.hasPrintPermission()) return;
    this.printBusyId.set(row.publicId);
    this.error.set(null);
    this.api
      .getPrint(row.publicId)
      .pipe(finalize(() => this.printBusyId.set(null)))
      .subscribe({
        next: (printDto) => {
          this.printExport.preview(buildSalesReturnPrintDocument(printDto, this.i18n), {
            resourceCode: this.resourceCode,
            fileName: `sales-return-${printDto.documentNo}`,
            documentKind: 'sales-return',
          });
        },
        error: (err) =>
          this.error.set(resolveSalesReturnError(err, this.i18n, 'salesReturnManagement.actionError')),
      });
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
    const headers = ['DocumentNo', 'InvoiceRef', 'Date', 'Customer', 'Reason', 'Amount', 'Status'];
    return mapListRowsToDocument({
      title: this.i18n.translate('salesReturnManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.documentNo,
          r.originalSalesInvoiceDocumentNo ?? '—',
          r.returnDate,
          this.customerName(r),
          this.returnReason(r),
          `${r.refundAmount} ${r.currencyCode}`,
          this.statusLabel(r),
        ],
      })),
      locale: this.i18n.lang(),
      documentKind: 'sales-return',
    });
  }

  private refreshSummary(): void {
    this.api
      .getSummary({
        customerPartnerPublicId: this.appliedCustomerId() || undefined,
        fromUtc: this.appliedFromDate() ? `${this.appliedFromDate()}T00:00:00Z` : undefined,
        toUtc: this.appliedToDate() ? `${this.appliedToDate()}T23:59:59Z` : undefined,
      })
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => this.summary.set(summary));
  }

  private ensureUserThenLoad(): void {
    this.api
      .getSummary()
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => this.summary.set(summary));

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
