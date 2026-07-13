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
import {
  DocumentStatus,
  type DocumentStatusValue,
  type PurchaseRequestListItemDto,
} from '../../../../core/purchases/purchase-request.model';
import {
  authHasPurchaseRequestCreatePermission,
  authHasPurchaseRequestViewPermission,
} from '../../../../core/purchases/purchase-request-permissions';
import {
  PurchaseRequestsService,
} from '../../../../core/purchases/purchase-requests.service';
import type { PurchaseRequestsSummaryDto } from '../../../../core/purchases/purchase-request.model';
import {
  resolvePurchaseRequestError,
} from '../../../../core/purchases/purchase-request-error.util';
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
  purchaseRequestStatusBadgeClass,
  purchaseRequestStatusLabelKey,
} from '../purchase-request.util';

@Component({
  selector: 'app-purchase-request-management',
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
  templateUrl: './purchase-request-management.component.html',
  styleUrl: './purchase-request-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseRequestManagementComponent extends BaseReportComponent {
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
  private readonly listRequest = new Subject<AppTableLazyEvent>();
  private lastLazy: AppTableLazyEvent = {
    first: 0,
    rows: 10,
    sortField: null,
    sortOrder: null,
    globalFilter: '',
    filters: {},
  };
protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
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
protected readonly columns = computed<AppTableColumn[]>(() => [
    { field: 'documentNo', header: this.i18n.translate('purchaseRequestManagement.colDocumentNo'), minWidth: '8rem' },
    { field: 'requestDate', header: this.i18n.translate('purchaseRequestManagement.colDate'), minWidth: '8rem' },
    { field: 'branch', header: this.i18n.translate('purchaseRequestManagement.colBranch'), minWidth: '10rem' },
    { field: 'supplier', header: this.i18n.translate('purchaseRequestManagement.colSupplier'), minWidth: '12rem' },
    { field: 'lineCount', header: this.i18n.translate('purchaseRequestManagement.colLines'), minWidth: '6rem' },
    { field: 'netTotal', header: this.i18n.translate('purchaseRequestManagement.colTotal'), minWidth: '8rem', align: 'end' },
    { field: 'status', header: this.i18n.translate('purchaseRequestManagement.colStatus'), minWidth: '8rem' },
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

  protected applyFilters(): void {
    this.appliedBranchId.set(this.draftBranchId());
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.appliedSearch.set(this.draftSearch().trim());
    this.reloadFirstPage();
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
