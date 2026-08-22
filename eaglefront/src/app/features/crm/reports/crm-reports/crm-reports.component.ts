import { toastPermissionWarning } from '../../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { HttpErrorResponse } from '@angular/common/http';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { CrmDashboardService } from '../../../../core/crm/crm-dashboard.service';
import { CrmReportsService } from '../../../../core/crm/crm-reports.service';
import { CrmPipelineService } from '../../../../core/crm/crm-pipeline.service';
import type {
  PipelineStageDurationReportDto,
  SalesFunnelReportDto,
  SalesFunnelStageRowDto,
  SalesRepPerformanceReportDto,
  SalesRepPerformanceRowDto,
} from '../../../../core/crm/crm-activity.model';
import type { PipelineStageListItemDto } from '../../../../core/crm/crm-opportunity.model';
import { CRM_REPORT_PERMISSIONS } from '../../../../core/crm/crm-lead-permissions';
import { ApiBusinessError } from '../../../../core/errors/api-business.error';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import { formatCrmMoney, crmDisplayName } from '../../crm.util';

@Component({
  selector: 'app-crm-reports',
  imports: [TranslatePipe],
  templateUrl: './crm-reports.component.html',
  styleUrls: ['../../../accounting-reports/rep-shared.scss', './crm-reports.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CrmReportsComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly reportsApi = inject(CrmReportsService);
  private readonly pipelineApi = inject(CrmPipelineService);
  private readonly dashboardApi = inject(CrmDashboardService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(false);
  protected readonly funnel = signal<SalesFunnelReportDto | null>(null);
  protected readonly forecastTotal = signal<number | null>(null);
  protected readonly repPerformance = signal<SalesRepPerformanceReportDto | null>(null);
  protected readonly stageDuration = signal<PipelineStageDurationReportDto | null>(null);
  protected readonly dashboardTotalLeads = signal(0);
  protected readonly dashboardWon = signal(0);
  protected readonly stageCatalog = signal<PipelineStageListItemDto[]>([]);
  protected readonly activeTab = signal<'funnel' | 'forecast' | 'reps'>('funnel');

  protected readonly lang = computed(() => this.i18n.lang());

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('crm.reports.noPermission'), 'crm-reports-perm-0');
      }
    });

    afterNextRender(() => this.load());
  }

  protected hasViewPermission(): boolean {
    const p = CRM_REPORT_PERMISSIONS.view;
    return this.auth.hasPermission(p) || this.auth.tokenHasPermission(p);
  }

  protected money(value: number | null | undefined): string {
    return formatCrmMoney(value, this.lang());
  }

  protected setTab(tab: 'funnel' | 'forecast' | 'reps'): void {
    this.activeTab.set(tab);
  }

  protected refresh(): void {
    this.load();
  }

  protected funnelLeads(): number {
    return this.dashboardTotalLeads();
  }

  protected wonCount(): number {
    return this.dashboardWon();
  }

  protected avgDealValue(): number {
    const won = this.dashboardWon();
    const f = this.funnel();
    if (!won || !f) {
      return 0;
    }
    return f.totalEstimatedValue / Math.max(1, f.totalOpenOpportunities);
  }

  protected goalPercent(): number {
    const total = this.funnel()?.totalEstimatedValue ?? 0;
    const goal = 3_450_000;
    if (goal <= 0) {
      return 0;
    }
    return Math.min(100, Math.round((total / goal) * 100));
  }

  protected goalRemaining(): number {
    const total = this.funnel()?.totalEstimatedValue ?? 0;
    return Math.max(0, 3_450_000 - total);
  }

  protected stageDurationAvg(): string {
    const rows = this.stageDuration()?.stages ?? [];
    if (rows.length === 0) {
      return '—';
    }
    const avg = Math.round(rows.reduce((sum, r) => sum + r.averageDays, 0) / rows.length);
    return this.i18n.translate('crm.opportunity.days', { count: avg });
  }

  protected winRate(): string {
    const reps = this.repPerformance()?.rows ?? [];
    if (reps.length === 0) {
      return '—';
    }
    const won = reps.reduce((s, r) => s + r.wonOpportunities, 0);
    const total = reps.reduce((s, r) => s + r.wonOpportunities + r.lostOpportunities, 0);
    if (total === 0) {
      return '0%';
    }
    return `${((won / total) * 100).toFixed(1)}%`;
  }

  protected repWinRate(row: SalesRepPerformanceRowDto): string {
    const total = row.wonOpportunities + row.lostOpportunities;
    if (total === 0) {
      return '—';
    }
    return `${((row.wonOpportunities / total) * 100).toFixed(1)}%`;
  }

  protected funnelStageLabel(row: SalesFunnelStageRowDto): string {
    const stage = this.stageCatalog().find((s) => s.publicId === row.pipelineStagePublicId);
    if (stage) {
      return crmDisplayName(stage, this.lang());
    }
    return crmDisplayName({ nameAr: row.stageNameAr, nameEn: row.stageNameEn }, this.lang());
  }

  protected repLabel(row: SalesRepPerformanceRowDto): string {
    if (!row.salesRepresentativePublicId) {
      return this.i18n.translate('crm.reports.unassignedRep');
    }
    return crmDisplayName(
      { nameAr: row.salesRepresentativeNameAr, nameEn: row.salesRepresentativeNameEn },
      this.lang(),
    );
  }

  protected funnelTableTotals(): { count: number; totalValue: number; weightedValue: number } {
    const stages = this.funnel()?.stages ?? [];
    return stages.reduce(
      (acc, row) => ({
        count: acc.count + row.opportunityCount,
        totalValue: acc.totalValue + row.totalEstimatedValue,
        weightedValue: acc.weightedValue + row.weightedValue,
      }),
      { count: 0, totalValue: 0, weightedValue: 0 },
    );
  }

  protected repTableTotals(): {
    leadsCreated: number;
    leadsConverted: number;
    openOpportunities: number;
  } {
    const rows = this.repPerformance()?.rows ?? [];
    return rows.reduce(
      (acc, row) => ({
        leadsCreated: acc.leadsCreated + row.leadsCreated,
        leadsConverted: acc.leadsConverted + row.leadsConverted,
        openOpportunities: acc.openOpportunities + row.openOpportunities,
      }),
      { leadsCreated: 0, leadsConverted: 0, openOpportunities: 0 },
    );
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loading.set(true);
    forkJoin({
      funnel: this.reportsApi.getFunnel(),
      forecast: this.reportsApi.getForecast(),
      reps: this.reportsApi.getRepPerformance(),
      duration: this.reportsApi.getStageDuration(),
      dashboard: this.dashboardApi.getDashboard(),
      stages: this.pipelineApi.listStages(),
    })
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ funnel, forecast, reps, duration, dashboard, stages }) => {
          this.funnel.set(funnel);
          this.forecastTotal.set(forecast.totalForecast);
          this.repPerformance.set(reps);
          this.stageDuration.set(duration);
          this.stageCatalog.set(stages);
          this.dashboardTotalLeads.set(dashboard.totalLeads);
          this.dashboardWon.set(dashboard.wonOpportunities);
        },
        error: (err: unknown) => this.error.set(this.resolveError(err)),
      });
  }

  private resolveError(err: unknown): string {
    if (err instanceof ApiBusinessError) {
      return err.message;
    }
    if (err instanceof HttpErrorResponse && err.status === 403) {
      return this.i18n.translate('crm.reports.errorForbidden');
    }
    return this.i18n.translate('login.errors.generic');
  }
}
