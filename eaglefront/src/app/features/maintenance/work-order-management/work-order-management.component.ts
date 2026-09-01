import { FormsModule } from '@angular/forms';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, catchError, finalize, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  MaintenanceWorkOrderStatus,
  type MaintenanceWorkOrderListItemDto,
  type MaintenanceWorkOrderStatusValue,
  type MaintenanceWorkOrderSummaryDto,
} from '../../../core/maintenance/maintenance-work-order.model';
import {
  authHasMaintenanceWorkOrderCreatePermission,
  authHasMaintenanceWorkOrderPrintPermission,
  authHasMaintenanceWorkOrderViewPermission,
} from '../../../core/maintenance/maintenance-work-order-permissions';
import { MaintenanceWorkOrdersService } from '../../../core/maintenance/maintenance-work-orders.service';
import { PrintExportFacade } from '../../../core/print-export/services/print-export-facade.service';
import { resolveMaintenanceWorkOrderError } from '../work-orders/work-order-error.util';
import { buildMaintenanceWorkOrderPrintDocument } from '../work-orders/work-order-print.util';
import {
  customerInitials,
  formatWorkOrderDate,
  workOrderStatusBadgeClass,
  workOrderStatusLabel,
} from '../work-orders/work-order.util';
import type { MaintenanceWorkOrdersSummaryQuery } from '../../../core/maintenance/maintenance-work-order.model';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';

export type WorkOrderStatusFilter = '' | 'open' | 'inProgress' | 'ready' | 'closed';

const STATUS_FILTER_MAP: Record<Exclude<WorkOrderStatusFilter, ''>, MaintenanceWorkOrderStatusValue> = {
  open: MaintenanceWorkOrderStatus.Open,
  inProgress: MaintenanceWorkOrderStatus.InProgress,
  ready: MaintenanceWorkOrderStatus.ReadyForInvoice,
  closed: MaintenanceWorkOrderStatus.Closed,
};

@Component({
  selector: 'app-work-order-management',
  imports: [
    FormsModule,
    TranslatePipe, DecimalPipe,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './work-order-management.component.html',
  styleUrls: ['./work-order-management.component.scss', '../work-orders/_maintenance-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkOrderManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  protected readonly MaintenanceWorkOrderStatus = MaintenanceWorkOrderStatus;
  protected readonly statusFilters: readonly WorkOrderStatusFilter[] = [
    '',
    'open',
    'inProgress',
    'ready',
    'closed',
  ];
  private readonly auth = inject(AuthService);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly printExport = inject(PrintExportFacade);
  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly printBusyId = signal<string | null>(null);
  protected readonly rows = signal<MaintenanceWorkOrderListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly summary = signal<MaintenanceWorkOrderSummaryDto | null>(null);
  protected readonly draftStatusFilter = signal<WorkOrderStatusFilter>('');
  protected readonly appliedStatusFilter = signal<WorkOrderStatusFilter>('');
  protected readonly draftSearch = signal('');
  protected readonly appliedSearch = signal('');
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0) {
      return { from: 0, to: 0, idx };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx };
  });

  protected readonly openNowCount = computed(() => {
    const s = this.summary();
    if (!s) {
      return 0;
    }
    return (s.openCount ?? 0) + (s.inProgressCount ?? 0);
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('maintenanceWorkOrderManagement.noPermission'), 'work-order-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const filter = this.appliedStatusFilter();
          const status = filter ? STATUS_FILTER_MAP[filter] : undefined;
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              status,
              search: this.appliedSearch().trim() || undefined,
              fromUtc: fromUtc ?? undefined,
              toUtc: toUtc ?? undefined,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (list) => {
          this.rows.set(list.items ?? []);
          this.totalCount.set(list.totalCount ?? 0);
          this.totalPages.set(list.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(this.resolveError(err));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasMaintenanceWorkOrderViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasMaintenanceWorkOrderCreatePermission(this.auth);
  }

  protected hasPrintPermission(): boolean {
    return authHasMaintenanceWorkOrderPrintPermission(this.auth);
  }

  protected statusFilterKey(filter: WorkOrderStatusFilter): string {
    switch (filter) {
      case 'open':
        return 'maintenanceWorkOrderManagement.statusFilterOpen';
      case 'inProgress':
        return 'maintenanceWorkOrderManagement.statusFilterInProgress';
      case 'ready':
        return 'maintenanceWorkOrderManagement.statusFilterReady';
      case 'closed':
        return 'maintenanceWorkOrderManagement.statusFilterClosed';
      default:
        return 'maintenanceWorkOrderManagement.statusFilterAll';
    }
  }

  protected statusLabel(status: MaintenanceWorkOrderStatusValue): string {
    return workOrderStatusLabel(this.i18n, status);
  }

  protected statusClass(status: MaintenanceWorkOrderStatusValue): string {
    return workOrderStatusBadgeClass(status);
  }

  protected formatDate(dateLike: string): string {
    return formatWorkOrderDate(this.i18n, dateLike);
  }

  protected localizedName(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en : ar;
  }

  protected customerAvatar(row: MaintenanceWorkOrderListItemDto): string {
    return customerInitials(row.customerNameAr, row.customerNameEn, this.i18n.lang());
  }

  protected setStatusFilter(filter: WorkOrderStatusFilter): void {
    this.draftStatusFilter.set(filter);
    this.appliedStatusFilter.set(filter);
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected applySearch(): void {
    this.appliedSearch.set(this.draftSearch().trim());
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected onSearchKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      this.applySearch();
    }
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestLoad();
  }

  protected createWorkOrder(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigate(['/app/maintenance/work-orders/new']);
  }

  protected openWorkOrder(row: MaintenanceWorkOrderListItemDto): void {
    void this.router.navigate(['/app/maintenance/work-orders', row.publicId]);
  }

  protected printRow(row: MaintenanceWorkOrderListItemDto, event: Event): void {
    event.stopPropagation();
    if (!this.hasPrintPermission()) {
      return;
    }
    this.printBusyId.set(row.publicId);
    this.api
      .getByPublicId(row.publicId)
      .pipe(finalize(() => this.printBusyId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.printExport.preview(buildMaintenanceWorkOrderPrintDocument(detail, this.i18n), {
            resourceCode: 'maintenance.work-order',
            fileName: `maintenance-work-order-${detail.documentNo}`,
            documentKind: 'maintenance-work-order',
          });
        },
        error: (err) => this.error.set(this.resolveError(err)),
      });
  }

  private buildSummaryQuery(): MaintenanceWorkOrdersSummaryQuery {
    const filter = this.appliedStatusFilter();
    const status = filter ? STATUS_FILTER_MAP[filter] : undefined;
    const search = this.appliedSearch().trim();
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return {
      status,
      search: search || undefined,
      fromUtc: fromUtc ?? undefined,
      toUtc: toUtc ?? undefined,
    };
  }

  private refreshSummary(): void {
    this.api
      .getSummary(this.buildSummaryQuery())
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((summary) => this.summary.set(summary));
  }

  private ensureUserThenLoad(): void {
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
    return resolveMaintenanceWorkOrderError(err, this.i18n);
  }
}
