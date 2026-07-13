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
import type { PurchaseReturnListItemDto } from '../../../../core/purchases/purchase-return.model';
import type { PurchaseReturnsSummaryDto } from '../../../../core/purchases/purchase-return.model';
import {
  authHasPurchaseReturnCreatePermission,
  authHasPurchaseReturnDeletePermission,
  authHasPurchaseReturnEditPermission,
  authHasPurchaseReturnPrintPermission,
  authHasPurchaseReturnViewPermission,
} from '../../../../core/purchases/purchase-return-permissions';
import {
  PurchaseReturnsService,
} from '../../../../core/purchases/purchase-returns.service';
import {
  resolvePurchaseReturnError,
} from '../../../../core/purchases/purchase-return-error.util';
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
  buildPurchaseReturnPrintDocument,
} from '../purchase-return-print.util';
import {
  PURCHASE_RETURN_STATUS_FILTERS,
  canDeletePurchaseReturn,
  canEditPurchaseReturn,
  displayReturnStatusBadgeClass,
  displayReturnStatusLabelKey,
  formatPurchaseReturnDate,
  listQueryFromReturnStatusFilter,
  purchaseReturnStatusFilterKey,
  reasonBreakdownLabel,
  reasonLabel,
  supplierInitials,
  type PurchaseReturnStatusFilter,
} from '../purchase-return.util';

const SUPPLIER_SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-purchase-return-management',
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
  templateUrl: './purchase-return-management.component.html',
  styleUrl: './purchase-return-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseReturnManagementComponent extends BaseReportComponent {
  protected readonly statusFilters = PURCHASE_RETURN_STATUS_FILTERS;

  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseReturnsService);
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

  private readonly supplierSearchRequest = new Subject<string>();

  protected override readonly resourceCode = 'purchases.return';
  protected override readonly printDocumentKind = 'purchase-return';

  protected override get reportFileName(): string {
    return 'purchase-returns';
  }
protected readonly loading = signal(false);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly deleteVisible = signal(false);
  protected readonly pendingDelete = signal<PurchaseReturnListItemDto | null>(null);
  protected readonly deleteEntityLabel = computed(() => this.pendingDelete()?.documentNo ?? '');
  protected readonly printBusyId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<PurchaseReturnListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<PurchaseReturnsSummaryDto | null>(null);

  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftStatusFilter = signal<PurchaseReturnStatusFilter>('all');
  protected readonly draftSupplierSearch = signal('');
  protected readonly draftSupplierId = signal('');
  protected readonly supplierPickerOpen = signal(false);
  protected readonly supplierOptions = signal<PartnerListItemDto[]>([]);
  protected readonly supplierSearchLoading = signal(false);

  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedStatusFilter = signal<PurchaseReturnStatusFilter>('all');
  protected readonly appliedSupplierId = signal('');
protected readonly reasonBreakdown = computed(() => this.summary()?.reasonBreakdown ?? []);

  protected readonly maxReasonValue = computed(() => {
    const items = this.reasonBreakdown();
    if (items.length === 0) return 1;
    return Math.max(...items.map((r) => r.totalNetValue), 1);
  });

  protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'documentNo', header: this.i18n.translate('purchaseReturnManagement.colReturnNo'), minWidth: '8rem' },
    { field: 'invoiceRef', header: this.i18n.translate('purchaseReturnManagement.colInvoiceRef'), minWidth: '8rem' },
    { field: 'supplier', header: this.i18n.translate('purchaseReturnManagement.colSupplier'), minWidth: '12rem' },
    { field: 'returnDate', header: this.i18n.translate('purchaseReturnManagement.colDate'), minWidth: '8rem' },
    { field: 'reason', header: this.i18n.translate('purchaseReturnManagement.colReason'), minWidth: '10rem' },
    { field: 'refundAmount', header: this.i18n.translate('purchaseReturnManagement.colAmount'), minWidth: '8rem', align: 'end' },
    { field: 'status', header: this.i18n.translate('purchaseReturnManagement.colStatus'), minWidth: '8rem' },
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
              supplierPartnerPublicId: this.appliedSupplierId() || undefined,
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
          this.error.set(resolvePurchaseReturnError(err, this.i18n, 'purchaseReturnManagement.loadError'));
        },
      });

    this.supplierSearchRequest
      .pipe(
        debounceTime(SUPPLIER_SEARCH_DEBOUNCE_MS),
        switchMap((q) => {
          const trimmed = q.trim();
          if (trimmed.length < 2) {
            this.supplierOptions.set([]);
            return EMPTY;
          }
          this.supplierSearchLoading.set(true);
          return this.partnersApi
            .listPaged({
              pageNumber: 1,
              pageSize: 25,
              search: trimmed,
              partnerType: PartnerType.Supplier,
              includeInactive: false,
            })
            .pipe(
              map((page) => page.items ?? []),
              catchError(() => of([] as PartnerListItemDto[])),
              finalize(() => this.supplierSearchLoading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.supplierOptions.set(items));

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseReturnViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasPurchaseReturnCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasPurchaseReturnEditPermission(this.auth);
  }

  protected hasDeletePermission(): boolean {
    return authHasPurchaseReturnDeletePermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasPurchaseReturnPrintPermission(this.auth);
  }

  protected statusFilterKey = purchaseReturnStatusFilterKey;

  protected supplierName(row: PurchaseReturnListItemDto): string {
    const ar = row.supplierNameAr?.trim();
    const en = row.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected supplierAvatarInitials(row: PurchaseReturnListItemDto): string {
    return supplierInitials(row.supplierNameAr, row.supplierNameEn, this.i18n.lang());
  }

  protected returnReason(row: PurchaseReturnListItemDto): string {
    return reasonLabel(row, this.i18n.lang());
  }

  protected breakdownLabel = reasonBreakdownLabel;

  protected statusLabel(row: PurchaseReturnListItemDto): string {
    return this.i18n.translate(displayReturnStatusLabelKey(row.status));
  }

  protected statusClass(row: PurchaseReturnListItemDto): string {
    return displayReturnStatusBadgeClass(row.status);
  }

  protected formatDate(dateLike: string | null | undefined): string {
    return formatPurchaseReturnDate(dateLike, this.i18n.lang());
  }

  protected reasonBarWidth(percent: number): string {
    return `${Math.max(0, Math.min(100, percent))}%`;
  }

  protected onSupplierSearchInput(value: string): void {
    this.draftSupplierSearch.set(value);
    this.draftSupplierId.set('');
    this.supplierPickerOpen.set(true);
    this.supplierSearchRequest.next(value);
  }

  protected selectSupplier(p: PartnerListItemDto): void {
    this.draftSupplierId.set(p.publicId);
    this.draftSupplierSearch.set(this.supplierOptionLabel(p));
    this.supplierPickerOpen.set(false);
  }

  protected clearSupplier(): void {
    this.draftSupplierId.set('');
    this.draftSupplierSearch.set('');
    this.supplierOptions.set([]);
  }

  protected supplierOptionLabel(p: PartnerListItemDto): string {
    return this.i18n.lang() === 'en' ? p.nameEn || p.nameAr : p.nameAr || p.nameEn;
  }

  protected setStatusFilter(filter: PurchaseReturnStatusFilter): void {
    this.draftStatusFilter.set(filter);
    this.appliedStatusFilter.set(filter);
    this.reloadFirstPage();
  }

  protected applyFilters(): void {
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.appliedStatusFilter.set(this.draftStatusFilter());
    this.appliedSupplierId.set(this.draftSupplierId());
    this.reloadFirstPage();
  }
protected createReturn(): void {
    if (!this.hasCreatePermission()) return;
    void this.router.navigate(['/app/purchases/returns/new']);
  }

  protected openReturn(row: PurchaseReturnListItemDto): void {
    void this.router.navigate(['/app/purchases/returns', row.publicId]);
  }

  protected editReturn(row: PurchaseReturnListItemDto, event?: Event): void {
    event?.stopPropagation();
    void this.router.navigate(['/app/purchases/returns', row.publicId, 'edit']);
  }

  protected canEditRow(row: PurchaseReturnListItemDto): boolean {
    return canEditPurchaseReturn(row.status) && this.hasEditPermission();
  }

  protected canDeleteRow(row: PurchaseReturnListItemDto): boolean {
    return canDeletePurchaseReturn(row.status) && this.hasDeletePermission();
  }

  protected deleteReturn(row: PurchaseReturnListItemDto, event?: Event): void {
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
          this.error.set(resolvePurchaseReturnError(err, this.i18n, 'purchaseReturnManagement.actionError')),
      });
  }

  protected printRow(row: PurchaseReturnListItemDto, event?: Event): void {
    event?.stopPropagation();
    if (!this.hasPrintPermission()) return;
    this.printBusyId.set(row.publicId);
    this.error.set(null);
    this.api
      .getPrint(row.publicId)
      .pipe(finalize(() => this.printBusyId.set(null)))
      .subscribe({
        next: (printDto) => {
          this.printExport.preview(buildPurchaseReturnPrintDocument(printDto, this.i18n), {
            resourceCode: this.resourceCode,
            fileName: `purchase-return-${printDto.documentNo}`,
            documentKind: 'purchase-return',
          });
        },
        error: (err) =>
          this.error.set(resolvePurchaseReturnError(err, this.i18n, 'purchaseReturnManagement.actionError')),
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
    const headers = ['DocumentNo', 'InvoiceRef', 'Date', 'Supplier', 'Reason', 'Amount', 'Status'];
    return mapListRowsToDocument({
      title: this.i18n.translate('purchaseReturnManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.documentNo,
          r.originalPurchaseInvoiceDocumentNo ?? '—',
          r.returnDate,
          this.supplierName(r),
          this.returnReason(r),
          `${r.refundAmount} ${r.currencyCode}`,
          this.statusLabel(r),
        ],
      })),
      locale: this.i18n.lang(),
      documentKind: 'purchase-return',
    });
  }

  private refreshSummary(): void {
    this.api
      .getSummary({
        supplierPartnerPublicId: this.appliedSupplierId() || undefined,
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
