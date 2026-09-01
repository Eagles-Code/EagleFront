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
import { catchError, finalize, map, switchMap, take } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { SalesQuotationDisplayStatusValue } from '../../../../core/sales/sales-quotation.model';
import type { SalesQuotationListItemDto } from '../../../../core/sales/sales-quotation.model';
import type { SalesQuotationsSummaryDto } from '../../../../core/sales/sales-quotation.model';
import {
  authHasSalesQuotationCreatePermission,
  authHasSalesQuotationEditPermission,
  authHasSalesQuotationPrintPermission,
  authHasSalesQuotationViewPermission,
} from '../../../../core/sales/sales-quotation-permissions';
import { SalesQuotationsService } from '../../../../core/sales/sales-quotations.service';
import { resolveSalesQuotationError } from '../../../../core/sales/sales-quotation-error.util';
import { BranchesService } from '../../../../core/branches/branches.service';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import { ProductsService } from '../../../../core/products/products.service';
import { mapListRowsToDocument } from '../../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';
import type { SalesQuotationsSummaryQuery } from '../../../../core/sales/sales-quotation.model';
import { buildSalesQuotationPrintDocument, loadQuotationProductLogos } from '../sales-quotation-print.util';
import { hasActiveDateFilter } from '../../../../core/ui/management-summary.util';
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
    FormsModule,
    TranslatePipe, PrintExportToolbarComponent, DecimalPipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  
    CurrencyAmountPipe,
  
    CurrencyAmountOnlyPipe,
  ],
  templateUrl: './sales-quotation-management.component.html',
  styleUrl: './sales-quotation-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesQuotationManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  protected readonly statusFilters = SALES_QUOTATION_DISPLAY_FILTERS;

  private readonly auth = inject(AuthService);
  private readonly api = inject(SalesQuotationsService);
  private readonly branchesApi = inject(BranchesService);
  private readonly productsApi = inject(ProductsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected override readonly resourceCode = 'sales.quotation';
  protected override readonly printDocumentKind = 'sales-quotation';

  protected override get reportFileName(): string {
    return 'sales-quotations';
  }

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly printBusyId = signal<string | null>(null);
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

  protected readonly hasActiveFilters = computed(
    () =>
      Boolean(this.appliedBranchId()?.trim()) ||
      Boolean(this.appliedSearch()?.trim()) ||
      this.appliedStatusFilter() !== 'all' ||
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
        toastPermissionWarning(this.toast, this.i18n.translate('salesQuotationManagement.noPermission'), 'sales-quotation-management-perm-0');
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          this.loading.set(true);
          const displayFilter = this.appliedStatusFilter();
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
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

  protected formatDate = (dateLike: string | null | undefined): string =>
    formatQuotationDate(dateLike, this.i18n.lang());

  protected createQuotation(): void {
    if (!this.hasCreatePermission()) return;
    void this.router.navigate(['/app/sales/quotations/new']);
  }

  protected openQuotation(row: SalesQuotationListItemDto): void {
    void this.router.navigate(['/app/sales/quotations', row.publicId]);
  }

  protected editQuotation(row: SalesQuotationListItemDto, event: Event): void {
    event.stopPropagation();
    void this.router.navigate(['/app/sales/quotations', row.publicId, 'edit']);
  }

  protected canEditRow(row: SalesQuotationListItemDto): boolean {
    return canEditSalesQuotation(row.status) && this.hasEditPermission();
  }

  protected printRow(row: SalesQuotationListItemDto, event: Event): void {
    event.stopPropagation();
    if (!this.hasPrintPermission()) return;
    this.printBusyId.set(row.publicId);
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

  private buildSummaryQuery(): SalesQuotationsSummaryQuery {
    const displayFilter = this.appliedStatusFilter();
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return {
      branchPublicId: this.appliedBranchId() || null,
      displayStatus: displayFilter === 'all' ? null : displayFilter,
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
