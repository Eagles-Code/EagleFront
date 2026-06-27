import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  MaintenanceWorkOrderListItemDto,
  MaintenanceWorkOrderSummaryDto,
} from '../../../core/maintenance/maintenance-work-order.model';
import { MaintenanceWorkOrdersService } from '../../../core/maintenance/maintenance-work-orders.service';
import { authHasMaintenanceWorkOrderCreatePermission, authHasMaintenanceWorkOrderViewPermission } from '../../../core/maintenance/maintenance-work-order-permissions';
import {
  formatWorkOrderDate,
  workOrderStatusBadgeClass,
  workOrderStatusLabel,
} from '../work-orders/work-order.util';
import type { MaintenanceWorkOrderStatusValue } from '../../../core/maintenance/maintenance-work-order.model';

type DashboardPeriod = 'today' | 'week' | 'month';

@Component({
  selector: 'app-maintenance-dashboard',
  imports: [RouterLink, TranslatePipe, DecimalPipe],
  templateUrl: './maintenance-dashboard.component.html',
  styleUrls: ['./maintenance-dashboard.component.scss', '../work-orders/_maintenance-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceDashboardComponent {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  protected readonly periods: readonly DashboardPeriod[] = ['today', 'week', 'month'];
  protected readonly activePeriod = signal<DashboardPeriod>('week');
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly summary = signal<MaintenanceWorkOrderSummaryDto | null>(null);
  protected readonly recentRows = signal<MaintenanceWorkOrderListItemDto[]>([]);

  constructor() {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    forkJoin({
      summary: this.api.getSummary(),
      recent: this.api.listPaged({ pageNumber: 1, pageSize: 5 }),
    })
      .pipe(
        catchError(() => {
          this.error.set(this.i18n.translate('maintenanceDashboard.loadError'));
          return of({ summary: null, recent: { items: [], totalCount: 0, totalPages: 0 } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ summary, recent }) => {
        this.summary.set(summary);
        this.recentRows.set(recent.items ?? []);
        this.loading.set(false);
      });
  }

  protected hasViewPermission(): boolean {
    return authHasMaintenanceWorkOrderViewPermission(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasMaintenanceWorkOrderCreatePermission(this.auth);
  }

  protected setPeriod(period: DashboardPeriod): void {
    this.activePeriod.set(period);
  }

  protected periodKey(period: DashboardPeriod): string {
    switch (period) {
      case 'today':
        return 'maintenanceDashboard.periodToday';
      case 'month':
        return 'maintenanceDashboard.periodMonth';
      default:
        return 'maintenanceDashboard.periodWeek';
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

  protected openWorkOrder(row: MaintenanceWorkOrderListItemDto): void {
    void this.router.navigate(['/app/maintenance/work-orders', row.publicId]);
  }
}
