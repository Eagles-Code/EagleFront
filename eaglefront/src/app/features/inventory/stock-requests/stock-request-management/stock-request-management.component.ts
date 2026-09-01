import { FormsModule } from '@angular/forms';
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
import { EMPTY, Subject, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import {
  StockRequestStatus,
  type StockRequestListItemDto,
  type StockRequestStatusValue,
} from '../../../../core/inventory/stock-request.model';
import {
  authHasStockRequestCreatePermission,
  authHasStockRequestViewPermission,
} from '../../../../core/inventory/stock-request-permissions';
import { mapListRowsToDocument } from '../../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import type { StockRequestsSummaryDto } from '../../../../core/inventory/stock-request.model';
import { StockRequestsService } from '../../../../core/inventory/stock-requests.service';
import type { WarehouseLookupItem } from '../../../../core/models/warehouse.model';
import { WarehousesService } from '../../../../core/warehouses/warehouses.service';
import { resolveStockRequestError } from '../stock-request-error.util';
import type { StockRequestsSummaryQuery } from '../../../../core/inventory/stock-request.model';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-stock-request-management',
  imports: [
    FormsModule,
    TranslatePipe, PrintExportToolbarComponent,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './stock-request-management.component.html',
  styleUrl: './stock-request-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockRequestManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  protected readonly StockRequestStatus = StockRequestStatus;
  private readonly auth = inject(AuthService);
  private readonly api = inject(StockRequestsService);
  private readonly warehousesApi = inject(WarehousesService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'inventory.stock-request';

  protected override get reportFileName(): string {
    return 'stock-requests';
  }

  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly rows = signal<StockRequestListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly summary = signal<StockRequestsSummaryDto | null>(null);

  protected readonly warehouses = signal<WarehouseLookupItem[]>([]);
  protected readonly draftWarehouseId = signal('');
  protected readonly draftStatus = signal<string>('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedWarehouseId = signal('');
  protected readonly appliedStatus = signal<StockRequestStatusValue | null>(null);
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('stockRequestManagement.noPermission'), 'stock-request-management-perm-0');
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              warehousePublicId: this.appliedWarehouseId() || null,
              status: this.appliedStatus(),
              fromUtc,
              toUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => {
          this.rows.set(res.items ?? []);
          this.totalCount.set(res.totalCount ?? 0);
          this.totalPages.set(res.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveError(err));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasStockRequestViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasStockRequestCreatePermission(this.auth);
  }

  protected warehouseLabel(w: WarehouseLookupItem): string {
    const name = this.i18n.lang() === 'en' ? w.nameEn : w.nameAr;
    return w.code ? `${name} (${w.code})` : name;
  }

  protected warehouseName(row: StockRequestListItemDto, kind: 'requesting' | 'supplying'): string {
    if (kind === 'requesting') {
      return this.i18n.lang() === 'en' ? row.requestingWarehouseNameEn : row.requestingWarehouseNameAr;
    }
    return this.i18n.lang() === 'en' ? row.supplyingWarehouseNameEn : row.supplyingWarehouseNameAr;
  }

  protected statusLabel(status: StockRequestStatusValue): string {
    return this.i18n.translate(`stockRequestManagement.status.${status}`);
  }

  protected statusClass(status: StockRequestStatusValue): string {
    switch (status) {
      case StockRequestStatus.Draft:
        return 'itm-badge--draft';
      case StockRequestStatus.Submitted:
      case StockRequestStatus.UnderReview:
        return 'itm-badge--posted';
      case StockRequestStatus.Approved:
      case StockRequestStatus.PartiallyApproved:
      case StockRequestStatus.TransferCreated:
      case StockRequestStatus.Completed:
        return 'itm-badge--received';
      case StockRequestStatus.Rejected:
      case StockRequestStatus.Cancelled:
        return 'itm-badge--cancelled';
      default:
        return '';
    }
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
    const s = this.draftStatus();
    this.appliedWarehouseId.set(this.draftWarehouseId());
    this.appliedStatus.set(s ? (Number(s) as StockRequestStatusValue) : null);
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestLoad();
  }

  protected formatDate(dateLike: string): string {
    if (!dateLike) {
      return '—';
    }
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) {
      return '—';
    }
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  protected createRequest(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigate(['/app/inventory/stock-requests/new']);
  }

  protected openRequest(row: StockRequestListItemDto): void {
    void this.router.navigate(['/app/inventory/stock-requests', row.publicId]);
  }

  protected printList(): void {
    super.printReport();
  }

  protected override exportPdf(): void {
    super.exportPdf();
  }

  protected override exportExcel(): void {
    super.exportExcel();
  }

  protected override exportCsv(): void {
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const headers = ['Code', 'Requesting', 'Supplying', 'Date', 'Status', 'Lines', 'Qty', 'RequestedBy'];
    return mapListRowsToDocument({
      title: this.i18n.translate('stockRequestManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.code,
          this.warehouseName(r, 'requesting'),
          this.warehouseName(r, 'supplying'),
          r.requestedAt,
          this.statusLabel(r.status),
          String(r.lineCount),
          String(r.totalRequestedQty),
          r.requestedByName,
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private buildSummaryQuery(): StockRequestsSummaryQuery {
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return {
      warehousePublicId: this.appliedWarehouseId() || null,
      status: this.appliedStatus(),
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
    this.warehousesApi
      .lookup({ includeInactive: false })
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((warehouses) => this.warehouses.set(warehouses));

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
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
    this.refreshSummary();
  }

  private resolveError(err: unknown): string {
    return resolveStockRequestError(err, this.i18n);
  }
}
