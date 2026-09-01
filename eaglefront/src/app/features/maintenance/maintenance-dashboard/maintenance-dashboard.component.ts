import { CurrencyAmountPipe } from '../../../core/currency';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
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
import { ChartThemeService } from '../../../core/dashboard/luminous/chart-theme.service';
import { StyleVariantService } from '../../../core/theme/style-variant.service';
import { isModernDashboardStyle } from '../../../core/theme/appearance.util';
import { LumKpiCardComponent } from '../../../core/dashboard/luminous/lum-kpi-card.component';
import { lumKpiToneByIndex, type LumKpiTone } from '../../../core/dashboard/luminous/lum-chart.util';

type DashboardPeriod = 'today' | 'week' | 'month';
type ChartJsModule = typeof import('chart.js');
type ChartInstance = InstanceType<ChartJsModule['Chart']>;

@Component({
  selector: 'app-maintenance-dashboard',
  imports: [RouterLink, TranslatePipe, DecimalPipe, LumKpiCardComponent,
    CurrencyAmountPipe,
  ],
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
  private readonly chartTheme = inject(ChartThemeService);
  private readonly styleVariant = inject(StyleVariantService);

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
  protected readonly isLuminous = computed(() => isModernDashboardStyle(this.styleVariant.variant()));

  protected lumKpiTone(index: number): LumKpiTone {
    return lumKpiToneByIndex(index);
  }

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('maintenanceDashboard.noPermission'), 'maintenance-dashboard-perm-0');
      }
    });

    effect(() => {
      this.styleVariant.variant();
      this.i18n.lang();
      if (this.summary()) {
        this.scheduleChartsRender();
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
        datasets: [this.chartTheme.doughnutDataset(data)],
      },
      options: this.chartTheme.doughnutOptions(),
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
        datasets: [this.chartTheme.barDataset(data, 0, this.i18n.translate('maintenanceDashboard.chartWorkflowDataset'))],
      },
      options: this.chartTheme.horizontalBarOptions(),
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
        datasets: this.chartTheme.multiBarDatasets(
          [
            this.i18n.translate('maintenanceDashboard.colCompleted'),
            this.i18n.translate('maintenanceDashboard.colActive'),
          ],
          [
            summary.technicianPerformance.map((t) => t.completedCount),
            summary.technicianPerformance.map((t) => t.activeCount),
          ],
        ),
      },
      options: this.chartTheme.barOptions({
        plugins: {
          legend: {
            position: 'bottom',
            rtl: this.chartTheme.isRtl(),
          },
        },
      }),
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
