import { FormsModule } from '@angular/forms';
import { CurrencyAmountPipe } from '../../../core/currency';
import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
  effect,
} from '@angular/core';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, finalize, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  MaintenanceWorkOrderListItemDto,
  MaintenanceWorkOrderStatusValue,
} from '../../../core/maintenance/maintenance-work-order.model';
import { MaintenanceWorkOrderStatus } from '../../../core/maintenance/maintenance-work-order.model';
import { authHasMaintenanceWorkOrderViewPermission } from '../../../core/maintenance/maintenance-work-order-permissions';
import { MaintenanceWorkOrdersService } from '../../../core/maintenance/maintenance-work-orders.service';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  formatWorkOrderDate,
  workOrderStatusBadgeClass,
  workOrderStatusLabel,
} from '../work-orders/work-order.util';

@Component({
  selector: 'app-maintenance-integration-sales',
  imports: [
    FormsModule,
    RouterLink, TranslatePipe, DecimalPipe, AppPaginationNavComponent,
    AppDateInputComponent,
  
    CurrencyAmountPipe,
  ],
  templateUrl: './maintenance-integration-sales.component.html',
  styleUrls: ['./maintenance-integration-sales.component.scss', '../work-orders/_maintenance-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceIntegrationSalesComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly listRequest = new Subject<void>();

  protected readonly fetchPageSize = 500;
  protected readonly pageSize = 10;
  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly rows = signal<MaintenanceWorkOrderListItemDto[]>([]);

  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');

  protected readonly linkedRowsAll = computed(() =>
    this.rows().filter((r) => !!r.linkedSalesInvoicePublicId?.trim()),
  );

  protected readonly totalCount = computed(() => this.linkedRowsAll().length);

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalCount() / this.pageSize)),
  );

  protected readonly linkedRows = computed(() => {
    const all = this.linkedRowsAll();
    const start = this.pageIndex() * this.pageSize;
    return all.slice(start, start + this.pageSize);
  });

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    if (total === 0) {
      return { from: 0, to: 0, idx };
    }
    const from = idx * this.pageSize + 1;
    const to = Math.min(total, (idx + 1) * this.pageSize);
    return { from, to, idx };
  });

  protected readonly statTotalLinked = computed(() => this.linkedRowsAll().length);

  protected readonly statPartsValue = computed(() =>
    this.linkedRowsAll().reduce((sum, row) => sum + (row.partsTotal ?? 0), 0),
  );

  protected readonly statClosedCount = computed(() =>
    this.linkedRowsAll().filter(
      (row) =>
        row.status === MaintenanceWorkOrderStatus.Closed ||
        row.status === MaintenanceWorkOrderStatus.Delivered ||
        row.status === MaintenanceWorkOrderStatus.Completed,
    ).length,
  );

  protected readonly statOpenCount = computed(() =>
    this.linkedRowsAll().filter(
      (row) =>
        row.status === MaintenanceWorkOrderStatus.Open ||
        row.status === MaintenanceWorkOrderStatus.InProgress,
    ).length,
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(
          this.toast,
          this.i18n.translate('maintenanceIntegrationSales.noPermission'),
          'maintenance-integration-sales-perm-0',
        );
      }
    });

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
              pageNumber: 1,
              pageSize: this.fetchPageSize,
              fromUtc: fromUtc ?? undefined,
              toUtc: toUtc ?? undefined,
            })
            .pipe(
              catchError(() => {
                this.error.set(this.i18n.translate('maintenanceIntegrationSales.loadError'));
                return of({ items: [], totalCount: 0, totalPages: 0 });
              }),
              finalize(() => this.loading.set(false)),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((res) => {
        this.rows.set(res.items ?? []);
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasMaintenanceWorkOrderViewPermission(this.auth);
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
this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.pageIndex.set(0);
    this.requestLoad();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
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

  protected openWorkOrder(row: MaintenanceWorkOrderListItemDto): void {
    void this.router.navigate(['/app/maintenance/work-orders', row.publicId]);
  }

  private ensureUserThenLoad(): void {
    const u = this.auth.user();
    if (u?.permissions?.length) {
      this.requestLoad();
      return;
    }
    this.auth
      .loadCurrentUser()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.requestLoad(),
        error: () => this.requestLoad(),
      });
  }

  private requestLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }
}
