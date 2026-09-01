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
import {
  DocumentStatus,
  type DocumentStatusValue,
  type PurchaseOrderListItemDto,
} from '../../../../core/purchases/purchase-order.model';
import {
  authHasPurchaseOrderApprovePermission,
  authHasPurchaseOrderCreatePermission,
  authHasPurchaseOrderEditPermission,
  authHasPurchaseOrderViewPermission,
} from '../../../../core/purchases/purchase-order-permissions';
import { PurchaseOrdersService } from '../../../../core/purchases/purchase-orders.service';
import type { PurchaseOrdersSummaryDto } from '../../../../core/purchases/purchase-order.model';
import { resolvePurchaseOrderError } from '../../../../core/purchases/purchase-order-error.util';
import { BranchesService } from '../../../../core/branches/branches.service';
import type { BranchListItemDto } from '../../../../core/models/branch.model';
import { mapListRowsToDocument } from '../../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../../core/reporting/base-report.component';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../../core/forms/inputs/app-date-input.component';
import type { PurchaseOrdersSummaryQuery } from '../../../../core/purchases/purchase-order.model';
import {
  PURCHASE_ORDER_STATUS_FILTERS,
  canCancelPurchaseOrder,
  canCompletePurchaseOrder,
  canEditPurchaseOrder,
  canPostPurchaseOrder,
  canStartDeliveryPurchaseOrder,
  purchaseOrderStatusBadgeClass,
  purchaseOrderStatusFilterKey,
  purchaseOrderStatusLabelKey,
  type PurchaseOrderStatusFilter,
} from '../purchase-order.util';

@Component({
  selector: 'app-purchase-order-management',
  imports: [
    FormsModule,
    TranslatePipe, PrintExportToolbarComponent, DecimalPipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  
    CurrencyAmountPipe,
  ],
  templateUrl: './purchase-order-management.component.html',
  styleUrl: './purchase-order-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PurchaseOrderManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  protected readonly DocumentStatus = DocumentStatus;
  protected readonly statusFilters = PURCHASE_ORDER_STATUS_FILTERS;

  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseOrdersService);
  private readonly branchesApi = inject(BranchesService);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'purchases.purchase-order';

  protected override get reportFileName(): string {
    return 'purchase-orders';
  }

  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly actionBusyId = signal<string | null>(null);
  protected readonly rows = signal<PurchaseOrderListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly summary = signal<PurchaseOrdersSummaryDto | null>(null);
  protected readonly branches = signal<BranchListItemDto[]>([]);

  protected readonly draftBranchId = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly draftSearch = signal('');
  protected readonly draftStatusFilter = signal<PurchaseOrderStatusFilter>('all');
  protected readonly appliedBranchId = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly appliedSearch = signal('');
  protected readonly appliedStatusFilter = signal<PurchaseOrderStatusFilter>('all');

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
        toastPermissionWarning(this.toast, this.i18n.translate('purchaseOrderManagement.noPermission'), 'purchase-order-management-perm-0');
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) return EMPTY;
          this.loading.set(true);
          const statusFilter = this.appliedStatusFilter();
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId: this.appliedBranchId() || null,
              search: this.appliedSearch() || null,
              status: statusFilter === 'all' ? null : statusFilter,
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
          this.error.set(resolvePurchaseOrderError(err, this.i18n, 'purchaseOrderManagement.loadError'));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasPurchaseOrderViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasPurchaseOrderCreatePermission(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasPurchaseOrderEditPermission(this.auth);
  }

  protected hasApprovePermission(): boolean {
    return authHasPurchaseOrderApprovePermission(this.auth);
  }

  protected statusFilterKey = purchaseOrderStatusFilterKey;

  protected branchLabel(b: BranchListItemDto): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected supplierName(row: PurchaseOrderListItemDto): string {
    const ar = row.supplierNameAr?.trim();
    const en = row.supplierNameEn?.trim();
    if (this.i18n.lang() === 'en') return en || ar || '—';
    return ar || en || '—';
  }

  protected statusLabel(status: DocumentStatusValue): string {
    return this.i18n.translate(purchaseOrderStatusLabelKey(status));
  }

  protected statusClass(status: DocumentStatusValue): string {
    return purchaseOrderStatusBadgeClass(status);
  }

  protected setStatusFilter(filter: PurchaseOrderStatusFilter): void {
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

  protected formatDate(dateLike: string | null | undefined): string {
    if (!dateLike) return '—';
    const d = new Date(dateLike);
    if (Number.isNaN(d.getTime())) return '—';
    const locale = this.i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
    return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  protected createOrder(): void {
    if (!this.hasCreatePermission()) return;
    void this.router.navigate(['/app/purchases/orders/new']);
  }

  protected openOrder(row: PurchaseOrderListItemDto): void {
    void this.router.navigate(['/app/purchases/orders', row.publicId]);
  }

  protected editOrder(row: PurchaseOrderListItemDto): void {
    void this.router.navigate(['/app/purchases/orders', row.publicId, 'edit']);
  }

  protected canEditRow(row: PurchaseOrderListItemDto): boolean {
    return canEditPurchaseOrder(row.status) && this.hasEditPermission();
  }

  protected canPostRow(row: PurchaseOrderListItemDto): boolean {
    return canPostPurchaseOrder(row.status) && this.hasApprovePermission();
  }

  protected canStartDeliveryRow(row: PurchaseOrderListItemDto): boolean {
    return canStartDeliveryPurchaseOrder(row.status) && this.hasEditPermission();
  }

  protected canCompleteRow(row: PurchaseOrderListItemDto): boolean {
    return canCompletePurchaseOrder(row.status) && this.hasEditPermission();
  }

  protected canCancelRow(row: PurchaseOrderListItemDto): boolean {
    return canCancelPurchaseOrder(row.status) && this.hasEditPermission();
  }

  protected postOrder(row: PurchaseOrderListItemDto, event: Event): void {
    event.stopPropagation();
    this.runRowAction(row.publicId, () => this.api.post(row.publicId));
  }

  protected startDelivery(row: PurchaseOrderListItemDto, event: Event): void {
    event.stopPropagation();
    this.runRowAction(row.publicId, () => this.api.startDelivery(row.publicId));
  }

  protected completeOrder(row: PurchaseOrderListItemDto, event: Event): void {
    event.stopPropagation();
    this.runRowAction(row.publicId, () => this.api.complete(row.publicId));
  }

  protected cancelOrder(row: PurchaseOrderListItemDto, event: Event): void {
    event.stopPropagation();
    this.runRowAction(row.publicId, () => this.api.cancel(row.publicId));
  }

  protected printList(): void {
    super.printReport();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const headers = ['DocumentNo', 'Date', 'Supplier', 'ExpectedDelivery', 'Total', 'Status'];
    return mapListRowsToDocument({
      title: this.i18n.translate('purchaseOrderManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: this.rows().map((r) => ({
        cells: [
          r.documentNo,
          r.orderDate,
          this.supplierName(r),
          r.expectedDeliveryDate ?? '—',
          `${r.netTotal} ${r.currencyCode}`,
          this.statusLabel(r.status),
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  private runRowAction(publicId: string, action: () => ReturnType<PurchaseOrdersService['post']>): void {
    this.actionBusyId.set(publicId);
    action()
      .pipe(
        finalize(() => this.actionBusyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.refreshSummary();
          this.requestLoad();
        },
        error: (err: unknown) =>
          this.error.set(resolvePurchaseOrderError(err, this.i18n, 'purchaseOrderManagement.actionError')),
      });
  }

  private buildSummaryQuery(): PurchaseOrdersSummaryQuery {
    const statusFilter = this.appliedStatusFilter();
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return {
      branchPublicId: this.appliedBranchId() || null,
      status: statusFilter === 'all' ? null : statusFilter,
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
