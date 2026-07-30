import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  PLATFORM_ID,
  signal,
  viewChild, effect } from '@angular/core';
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
import {
  authHasMaintenanceWorkOrderCreatePermission,
  authHasMaintenanceWorkOrderViewPermission,
} from '../../../core/maintenance/maintenance-work-order-permissions';
import {
  formatWorkOrderDate,
  workOrderStatusBadgeClass,
  workOrderStatusLabel,
} from '../work-orders/work-order.util';
import type { MaintenanceWorkOrderStatusValue } from '../../../core/maintenance/maintenance-work-order.model';

type DashboardPeriod = 'today' | 'week' | 'month';
type ChartJsModule = typeof import('chart.js');
type ChartInstance = InstanceType<ChartJsModule['Chart']>;

@Component({
  selector: 'app-maintenance-dashboard',
  imports: [RouterLink, TranslatePipe, DecimalPipe],
  templateUrl: './maintenance-dashboard.component.html',
  styleUrls: ['./maintenance-dashboard.component.scss', '../work-orders/_maintenance-badges.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceDashboardComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(MaintenanceWorkOrdersService);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);

  private readonly statusChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('statusChartCanvas');
  private readonly workflowChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('workflowChartCanvas');
  private readonly technicianChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('technicianChartCanvas');

  private statusChart: ChartInstance | null = null;
  private workflowChart: ChartInstance | null = null;
  private technicianChart: ChartInstance | null = null;
  private chartJs: ChartJsModule | null = null;

  protected readonly periods: readonly DashboardPeriod[] = ['today', 'week', 'month'];
  protected readonly activePeriod = signal<DashboardPeriod>('week');
  protected readonly loading = signal(true);
  protected readonly summary = signal<MaintenanceWorkOrderSummaryDto | null>(null);
  protected readonly recentRows = signal<MaintenanceWorkOrderListItemDto[]>([]);

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('maintenanceDashboard.noPermission'), 'maintenance-dashboard-perm-0');
      }
    });

    this.destroyRef.onDestroy(() => this.destroyCharts());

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
        this.scheduleChartsRender();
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
    this.scheduleChartsRender();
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

  private scheduleChartsRender(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    afterNextRender(
      () => {
        void this.renderCharts();
      },
      { injector: this.injector },
    );
  }

  private async renderCharts(): Promise<void> {
    const summary = this.summary();
    if (!summary) {
      return;
    }

    if (!this.chartJs) {
      const chartModule = await import('chart.js');
      chartModule.Chart.register(...chartModule.registerables);
      this.chartJs = chartModule;
    }

    this.renderStatusChart(summary);
    this.renderWorkflowChart(summary);
    this.renderTechnicianChart(summary);
  }

  private renderStatusChart(summary: MaintenanceWorkOrderSummaryDto): void {
    const Chart = this.chartJs?.Chart;
    const canvas = this.statusChartCanvas()?.nativeElement;
    if (!Chart || !canvas) {
      return;
    }

    this.statusChart?.destroy();
    const labels = [
      this.i18n.translate('maintenanceDashboard.chartLegendOpen'),
      this.i18n.translate('maintenanceDashboard.chartLegendInProgress'),
      this.i18n.translate('maintenanceDashboard.chartLegendReady'),
      this.i18n.translate('maintenanceDashboard.chartLegendClosed'),
    ];
    const data = [summary.openCount, summary.inProgressCount, summary.readyForInvoiceCount, summary.closedCount];

    this.statusChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [
          {
            data,
            backgroundColor: ['#0369a1', '#b45309', '#059669', '#64748b'],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            rtl: this.i18n.lang() === 'ar',
          },
        },
      },
    });
  }

  private renderWorkflowChart(summary: MaintenanceWorkOrderSummaryDto): void {
    const Chart = this.chartJs?.Chart;
    const canvas = this.workflowChartCanvas()?.nativeElement;
    if (!Chart || !canvas) {
      return;
    }

    this.workflowChart?.destroy();
    const labels = [
      this.i18n.translate('maintenanceDashboard.statWaitingApproval'),
      this.i18n.translate('maintenanceDashboard.statWaitingParts'),
      this.i18n.translate('maintenanceDashboard.statDelayed'),
      this.i18n.translate('maintenanceDashboard.statOpen'),
      this.i18n.translate('maintenanceDashboard.statCompletedToday'),
    ];
    const data = [
      summary.waitingApprovalCount,
      summary.waitingPartsCount,
      summary.delayedOrdersCount,
      summary.openCount,
      summary.completedTodayCount,
    ];

    this.workflowChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: this.i18n.translate('maintenanceDashboard.chartWorkflowDataset'),
            data,
            backgroundColor: '#0ea5e9',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { precision: 0 },
          },
        },
      },
    });
  }

  private renderTechnicianChart(summary: MaintenanceWorkOrderSummaryDto): void {
    const Chart = this.chartJs?.Chart;
    const canvas = this.technicianChartCanvas()?.nativeElement;
    if (!Chart || !canvas || summary.technicianPerformance.length === 0) {
      return;
    }

    this.technicianChart?.destroy();
    const labels = summary.technicianPerformance.map((tech) =>
      this.localizedName(tech.technicianNameAr, tech.technicianNameEn),
    );

    this.technicianChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: this.i18n.translate('maintenanceDashboard.colCompleted'),
            data: summary.technicianPerformance.map((t) => t.completedCount),
            backgroundColor: '#059669',
            borderRadius: 4,
          },
          {
            label: this.i18n.translate('maintenanceDashboard.colActive'),
            data: summary.technicianPerformance.map((t) => t.activeCount),
            backgroundColor: '#f59e0b',
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            rtl: this.i18n.lang() === 'ar',
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0 },
          },
        },
      },
    });
  }

  private destroyCharts(): void {
    this.statusChart?.destroy();
    this.workflowChart?.destroy();
    this.technicianChart?.destroy();
    this.statusChart = null;
    this.workflowChart = null;
    this.technicianChart = null;
  }
}
