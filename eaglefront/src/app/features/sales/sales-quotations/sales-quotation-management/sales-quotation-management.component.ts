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
  map,
  switchMap,
  take,
} from 'rxjs/operators';
import {
  AuthService,
} from '../../../../core/auth/auth.service';
import {
  TranslatePipe,
} from '../../../../core/i18n/translate.pipe';
import type { SalesQuotationDisplayStatusValue } from '../../../../core/sales/sales-quotation.model';
import type { SalesQuotationListItemDto } from '../../../../core/sales/sales-quotation.model';
import type { SalesQuotationsSummaryDto } from '../../../../core/sales/sales-quotation.model';
import {
  authHasSalesQuotationCreatePermission,
  authHasSalesQuotationEditPermission,
  authHasSalesQuotationPrintPermission,
  authHasSalesQuotationViewPermission,
} from '../../../../core/sales/sales-quotation-permissions';
import {
  SalesQuotationsService,
} from '../../../../core/sales/sales-quotations.service';
import {
  resolveSalesQuotationError,
} from '../../../../core/sales/sales-quotation-error.util';
import {
  BranchesService,
} from '../../../../core/branches/branches.service';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import {
  ProductsService,
} from '../../../../core/products/products.service';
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
  buildSalesQuotationPrintDocument,
  loadQuotationProductLogos,
} from '../sales-quotation-print.util';
import {
  SALES_QUOTATION_DISPLAY_FILTERS,
  canEditSalesQuotation,
  customerInitials,
  formatQuotationDate,
  quotationDisplayStatusBadgeClass,
  quotationDisplayStatusLabelKey,
  rowDisplayStatus,
  salesQuotationDisplayFilterKey,
} from '../sales-quotation.util';

@Component({
  selector: 'app-sales-quotation-management',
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
  ],
  templateUrl: './sales-quotation-management.component.html',
  styleUrl: './sales-quotation-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesQuotationManagementComponent extends BaseReportComponent {
  protected readonly statusFilters = SALES_QUOTATION_DISPLAY_FILTERS;

  private readonly auth = inject(AuthService);
  private readonly api = inject(SalesQuotationsService);
  private readonly branchesApi = inject(BranchesService);
  private readonly productsApi = inject(ProductsService);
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


  protected override readonly resourceCode = 'sales.quotation';
  protected override readonly printDocumentKind = 'sales-quotation';

  protected override get reportFileName(): string {
    return 'sales-quotations';
  }
protected readonly loading = signal(false);
  protected readonly printBusyId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<SalesQuotationListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<SalesQuotationsSummaryDto | null>(null);
  protected readonly branches = signal<BranchListItemDto[]>([]);

  protected readonly draftBranchId = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftSearch = signal('');
  protected readonly draftStatusFilter = signal<SalesQuotationDisplayStatusValue | 'all'>('all');
  protected readonly appliedBranchId = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedSearch = signal('');
  protected readonly appliedStatusFilter = signal<SalesQuotationDisplayStatusValue | 'all'>('all');
protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'documentNo', header: this.i18n.translate('salesQuotationManagement.colDocumentNo'), minWidth: '8rem' },
    { field: 'quotationDate', header: this.i18n.translate('salesQuotationManagement.colQuotationDate'), minWidth: '8rem' },
    { field: 'customer', header: this.i18n.translate('salesQuotationManagement.colCustomer'), minWidth: '12rem' },
    { field: 'validUntil', header: this.i18n.translate('salesQuotationManagement.colValidUntil'), minWidth: '8rem' },
    { field: 'netTotal', header: this.i18n.translate('salesQuotationManagement.colTotal'), minWidth: '8rem', align: 'end' },
    { field: 'status', header: this.i18n.translate('salesQuotationManagement.colStatus'), minWidth: '8rem' },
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
          const displayFilter = this.appliedStatusFilter();
          return this.api
            .listPaged({
              pageNumber: page.pageNumber,
              pageSize: page.pageSize,
              branchPublicId: this.appliedBranchId() || null,
              search: this.appliedSearch() || null,
              displayStatus: displayFilter === 'all' ? null : displayFilter,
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
          this.error.set(resolveSalesQuotationError(err, this.i18n, 'salesQuotationManagement.loadError'));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasSalesQuotationViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasSalesQuotationCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasSalesQuotationEditPermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasSalesQuotationPrintPermission(this.auth);
  }

  protected statusFilterKey = salesQuotationDisplayFilterKey;

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected customerName(row: SalesQuotationListItemDto): string {
    const ar = row.customerNameAr?.trim();
    const en = row.customerNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected customerAvatarInitials(row: SalesQuotationListItemDto): string {
    return customerInitials(row.customerNameAr, row.customerNameEn, this.i18n.lang());
  }

  protected displayStatusLabel(row: SalesQuotationListItemDto): string {
    return this.i18n.translate(quotationDisplayStatusLabelKey(rowDisplayStatus(row)));
  }

  protected displayStatusClass(row: SalesQuotationListItemDto): string {
    return quotationDisplayStatusBadgeClass(rowDisplayStatus(row));
  }

  protected setStatusFilter(filter: SalesQuotationDisplayStatusValue | 'all'): void {
    this.draftStatusFilter.set(filter);
    this.appliedStatusFilter.set(filter);
    this.reloadFirstPage();
  }

  protected applyFilters(): void {
    this.appliedBranchId.set(this.draftBranchId());
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.appliedSearch.set(this.draftSearch().trim());
    this.appliedStatusFilter.set(this.draftStatusFilter());
    this.reloadFirstPage();
  }
protected formatDate = (dateLike: string | null | undefined): string =>
    formatQuotationDate(dateLike, this.i18n.lang());

  protected createQuotation(): void {
    if (!this.hasCreatePermission()) return;
    void this.router.navigate(['/app/sales/quotations/new']);
  }

  protected openQuotation(row: SalesQuotationListItemDto): void {
    void this.router.navigate(['/app/sales/quotations', row.publicId]);
  }

  protected editQuotation(row: SalesQuotationListItemDto, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/app/sales/quotations', row.publicId, 'edit']);
  }

  protected canEditRow(row: SalesQuotationListItemDto): boolean {
    return canEditSalesQuotation(row.status) && this.hasEditPermission();
  }

  protected printRow(row: SalesQuotationListItemDto, event?: Event): void {
    event?.stopPropagation();
    if (!this.hasPrintPermission()) return;
    this.printBusyId.set(row.publicId);
    this.error.set(null);
    this.api
      .getByPublicId(row.publicId)
      .pipe(
        switchMap((detail) =>
          loadQuotationProductLogos(
            this.productsApi,
            detail.lines.map((line) => line.productPublicId),
          ).pipe(map((productLogos) => ({ detail, productLogos }))),
        ),
        take(1),
        finalize(() => this.printBusyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ detail, productLogos }) => {
          this.printExport.preview(buildSalesQuotationPrintDocument(detail, this.i18n, { productLogos }), {
            resourceCode: this.resourceCode,
            fileName: `sales-quotation-${detail.documentNo}`,
            documentKind: 'sales-quotation',
          });
        },
        error: (err: unknown) =>
          this.error.set(resolveSalesQuotationError(err, this.i18n, 'salesQuotationManagement.actionError')),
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
    const headers = ['DocumentNo', 'Date', 'Customer', 'ValidUntil', 'Total', 'Status'];
    return mapListRowsToDocument({
      title: this.i18n.translate('salesQuotationManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.documentNo,
          r.quotationDate,
          this.customerName(r),
          r.validUntil ?? '—',
          `${r.netTotal} ${r.currencyCode}`,
          this.displayStatusLabel(r),
        ],
      })),
      locale: this.i18n.lang(),
      documentKind: 'sales-quotation',
    });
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
  }
}
