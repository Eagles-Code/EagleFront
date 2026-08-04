import { ToastService } from '../../../../../core/ui/toast.service';
import { DecimalPipe, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import { createToastErrorSignal } from '../../../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
  effect,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../../core/i18n/translate.pipe';
import type {
  ProjectDetailDto,
  ProjectMilestoneListItemDto,
  ProjectRiskListItemDto,
  ProjectSummaryDto,
  ProjectTaskListItemDto,
  ProjectWorkItemTreeNodeDto,
} from '../../../../../core/models/project.model';
import {
  ProjectRiskImpact,
  ProjectRiskProbability,
  ProjectRiskStatus,
  ProjectTaskStatus,
} from '../../../../../core/models/project.model';
import { ProjectBudgetLinesService } from '../../../../../core/projects/project-budget-lines.service';
import { ProjectMilestonesService } from '../../../../../core/projects/project-milestones.service';
import { ProjectRisksService } from '../../../../../core/projects/project-risks.service';
import { PROJECT_PERMISSIONS, authHasProjectPermission } from '../../../../../core/projects/project-permissions';
import { ProjectTasksService } from '../../../../../core/projects/project-tasks.service';
import { ProjectWorkItemsService } from '../../../../../core/projects/project-work-items.service';
import { ProjectsService } from '../../../../../core/projects/projects.service';
import {
  computeBudgetConsumedPercent,
  formatProjectDate,
  projectTaskStatusLabel,
  projectWorkItemTypeLabel,
  resolveProjectWorkspaceError,
} from '../../../project.util';
import { bilingualName, workspaceProjectPublicId } from '../../project-workspace-tab.util';
import {
  buildOverviewPhases,
  buildWeeklyTaskBuckets,
  computeNodeProgress,
  computeScheduleDays,
  findActivePhase,
  isActivePhaseNode,
  progressBarClass,
  type OverviewPhaseItem,
} from '../../project-wbs.util';
import { ProjectWorkspaceExportMenuComponent } from '../../project-workspace-export-menu/project-workspace-export-menu.component';
import { ChartThemeService } from '../../../../../core/dashboard/luminous/chart-theme.service';
import { StyleVariantService } from '../../../../../core/theme/style-variant.service';

type ChartJsModule = typeof import('chart.js');
type ChartInstance = InstanceType<ChartJsModule['Chart']>;
type RiskHeatLevel = 'critical' | 'high' | 'medium' | 'low';

@Component({
  selector: 'app-project-overview-tab',
  imports: [TranslatePipe, DecimalPipe, RouterLink, NgTemplateOutlet, ProjectWorkspaceExportMenuComponent],
  templateUrl: './project-overview-tab.component.html',
  styleUrl: './project-overview-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectOverviewTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly milestonesApi = inject(ProjectMilestonesService);
  private readonly risksApi = inject(ProjectRisksService);
  private readonly budgetApi = inject(ProjectBudgetLinesService);
  private readonly tasksApi = inject(ProjectTasksService);
  private readonly workItemsApi = inject(ProjectWorkItemsService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);
  private readonly chartTheme = inject(ChartThemeService);
  private readonly styleVariant = inject(StyleVariantService);

  private readonly weeklyChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('weeklyChartCanvas');
  private readonly budgetChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('budgetChartCanvas');
  private weeklyChart: ChartInstance | null = null;
  private budgetChart: ChartInstance | null = null;
  private chartJs: ChartJsModule | null = null;

  protected readonly loading = signal(true);
  protected readonly summary = signal<ProjectSummaryDto | null>(null);
  protected readonly project = signal<ProjectDetailDto | null>(null);
  protected readonly milestones = signal<ProjectMilestoneListItemDto[]>([]);
  protected readonly risks = signal<ProjectRiskListItemDto[]>([]);
  protected readonly tasks = signal<ProjectTaskListItemDto[]>([]);
  protected readonly tree = signal<ProjectWorkItemTreeNodeDto[]>([]);
  protected readonly budgetLines = signal<{ name: string; planned: number; actual: number }[]>([]);
  protected readonly searchQuery = signal('');

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly projectPublicId = computed(() => workspaceProjectPublicId(this.route));
  protected readonly budgetUsedPct = computed(() => {
    const s = this.summary();
    return s ? computeBudgetConsumedPercent(s.budgetAmount, s.actualAmount, s.completionPercentage) : 0;
  });
  protected readonly activePhase = computed(() => findActivePhase(this.tree(), this.tasks()));
  protected readonly overviewPhases = computed(() =>
    buildOverviewPhases(this.tree(), this.tasks(), this.milestones()),
  );
  protected readonly filteredOverviewPhases = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const phases = this.overviewPhases();
    if (!q) {
      return phases;
    }
    return phases.filter((p) => this.phaseName(p).toLowerCase().includes(q));
  });
  protected readonly filteredRisks = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const items = this.risks();
    if (!q) {
      return items;
    }
    return items.filter((r) => r.title.toLowerCase().includes(q));
  });
  protected readonly riskHeatmap = computed(() => {
    const groups: Record<RiskHeatLevel, ProjectRiskListItemDto[]> = {
      critical: [],
      high: [],
      medium: [],
      low: [],
    };
    for (const risk of this.filteredRisks()) {
      groups[this.riskHeatLevel(risk)].push(risk);
    }
    return groups;
  });
  protected readonly heatmapLevels: RiskHeatLevel[] = ['critical', 'high', 'medium', 'low'];
  protected readonly highRiskCount = computed(
    () => this.heatmapRisks('critical').length + this.heatmapRisks('high').length,
  );
  protected readonly mediumRiskCount = computed(() => this.heatmapRisks('medium').length);
  protected readonly scheduleInfo = computed(() => {
    const p = this.project();
    const s = this.summary();
    if (!p || !s) {
      return null;
    }
    return computeScheduleDays(p.plannedEndDate, p.plannedStartDate, s.completionPercentage);
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.weeklyChart?.destroy();
      this.budgetChart?.destroy();
    });

    effect(() => {
      this.styleVariant.variant();
      this.i18n.lang();
      if (this.tasks().length > 0 || this.budgetLines().length > 0) {
        this.scheduleCharts();
      }
    });

    this.load();
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.edit);
  }

  protected nodeName(node: ProjectWorkItemTreeNodeDto): string {
    return bilingualName(this.lang(), node.nameAr, node.nameEn);
  }

  protected phaseName(phase: OverviewPhaseItem): string {
    return bilingualName(this.lang(), phase.nameAr, phase.nameEn);
  }

  protected typeLabel(type: number): string {
    return projectWorkItemTypeLabel(type as never, this.i18n);
  }

  protected formatDate(value: string | null): string {
    return formatProjectDate(value, this.lang());
  }

  protected nodeProgress(node: ProjectWorkItemTreeNodeDto): number {
    return computeNodeProgress(node, this.tasks());
  }

  protected progressBarClass(pct: number): string {
    return progressBarClass(pct);
  }

  protected isActivePhase(node: ProjectWorkItemTreeNodeDto): boolean {
    return isActivePhaseNode(node, this.activePhase());
  }

  protected phaseStatusKey(phase: OverviewPhaseItem): string {
    switch (phase.status) {
      case 'completed':
        return 'projectWorkspace.milestoneCompleted';
      case 'active':
        return 'projectWorkspace.milestoneActive';
      default:
        return 'projectWorkspace.milestoneScheduled';
    }
  }

  protected phaseIcon(phase: OverviewPhaseItem): string {
    switch (phase.status) {
      case 'completed':
        return 'check_circle';
      case 'active':
        return 'rocket_launch';
      default:
        return 'hourglass_empty';
    }
  }

  protected phaseItemClass(phase: OverviewPhaseItem): string {
    return phase.status === 'active' ? 'pws-milestone-item pws-milestone-item--active' : 'pws-milestone-item';
  }

  protected heatmapRisks(level: RiskHeatLevel): ProjectRiskListItemDto[] {
    return this.riskHeatmap()[level];
  }

  protected heatmapLabel(level: RiskHeatLevel): string {
    switch (level) {
      case 'critical':
        return this.i18n.translate('projectWorkspace.riskHeatmapCritical');
      case 'high':
        return this.i18n.translate('projectWorkspace.riskHeatmapHigh');
      case 'medium':
        return this.i18n.translate('projectWorkspace.riskHeatmapMedium');
      default:
        return this.i18n.translate('projectWorkspace.riskHeatmapLow');
    }
  }

  protected heatmapCellClass(level: RiskHeatLevel): string {
    switch (level) {
      case 'critical':
        return 'pws-risk-heatmap__cell pws-risk-heatmap__cell--critical';
      case 'high':
        return 'pws-risk-heatmap__cell pws-risk-heatmap__cell--high';
      case 'medium':
        return 'pws-risk-heatmap__cell pws-risk-heatmap__cell--medium';
      default:
        return 'pws-risk-heatmap__cell pws-risk-heatmap__cell--low';
    }
  }

  protected load(): void {
    const projectPublicId = this.projectPublicId();
    if (!projectPublicId) {
      return;
    }
    this.loading.set(true);
    forkJoin({
      summary: this.projectsApi.getSummary(projectPublicId),
      project: this.projectsApi.getByPublicId(projectPublicId),
      milestones: this.milestonesApi.list(projectPublicId),
      risks: this.risksApi.list(projectPublicId, { status: ProjectRiskStatus.Open }),
      budgetLines: this.budgetApi.list(projectPublicId),
      tasks: this.tasksApi.list(projectPublicId),
      workItems: this.workItemsApi.listTree(projectPublicId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ summary, project, milestones, risks, budgetLines, tasks, workItems }) => {
          this.summary.set(summary);
          this.project.set(project);
          this.milestones.set(milestones);
          this.risks.set(risks);
          this.tasks.set(tasks);
          this.tree.set(workItems);
          this.budgetLines.set(
            budgetLines.map((l) => ({
              name: l.costCategoryCode || l.publicId,
              planned: l.plannedAmount,
              actual: l.actualAmount,
            })),
          );
          this.loading.set(false);
          this.scheduleCharts();
        },
        error: (err) => {
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private riskHeatLevel(risk: ProjectRiskListItemDto): RiskHeatLevel {
    const score = risk.probability + risk.impact;
    if (risk.impact === ProjectRiskImpact.Critical || score >= 7) {
      return 'critical';
    }
    if (score >= 5 || risk.probability >= ProjectRiskProbability.High) {
      return 'high';
    }
    if (score >= 3) {
      return 'medium';
    }
    return 'low';
  }

  private scheduleCharts(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    afterNextRender(() => void this.renderCharts(), { injector: this.injector });
  }

  private async ensureChartJs(): Promise<ChartJsModule> {
    if (!this.chartJs) {
      const chartModule = await import('chart.js');
      chartModule.Chart.register(...chartModule.registerables);
      this.chartJs = chartModule;
    }
    return this.chartJs;
  }

  private async renderCharts(): Promise<void> {
    await Promise.all([this.renderWeeklyChart(), this.renderBudgetChart()]);
  }

  private async renderWeeklyChart(): Promise<void> {
    const canvas = this.weeklyChartCanvas()?.nativeElement;
    const tasks = this.tasks();
    if (!canvas) {
      return;
    }

    const buckets = buildWeeklyTaskBuckets(tasks, 4, this.lang());
    const hasWeeklyData = buckets.some((b) => b.completed + b.inProgress + b.planned > 0);

    const chartModule = await this.ensureChartJs();
    const Chart = chartModule.Chart;
    this.weeklyChart?.destroy();

    if (hasWeeklyData && buckets.length > 1) {
      this.weeklyChart = new Chart(canvas, {
        type: 'bar',
        data: {
          labels: buckets.map((b) => b.label),
          datasets: this.chartTheme.multiBarDatasets(
            [
              projectTaskStatusLabel(ProjectTaskStatus.Completed, this.i18n),
              projectTaskStatusLabel(ProjectTaskStatus.InProgress, this.i18n),
              projectTaskStatusLabel(ProjectTaskStatus.NotStarted, this.i18n),
            ],
            [
              buckets.map((b) => b.completed),
              buckets.map((b) => b.inProgress),
              buckets.map((b) => b.planned),
            ],
          ),
        },
        options: this.chartTheme.stackedBarOptions({
          scales: {
            x: { stacked: true, grid: { color: this.chartTheme.gridColor() }, ticks: { color: this.chartTheme.surfaceVariant() } },
            y: { stacked: true, beginAtZero: true, ticks: { stepSize: 1, color: this.chartTheme.surfaceVariant() }, grid: { color: this.chartTheme.gridColor() } },
          },
        }),
      });
      return;
    }

    const completed = tasks.filter((t) => t.status === ProjectTaskStatus.Completed).length;
    const inProgress = tasks.filter((t) => t.status === ProjectTaskStatus.InProgress).length;
    const planned = tasks.filter(
      (t) =>
        t.status === ProjectTaskStatus.NotStarted ||
        t.status === ProjectTaskStatus.OnHold ||
        t.status === ProjectTaskStatus.Cancelled,
    ).length;

    this.weeklyChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: [
          projectTaskStatusLabel(ProjectTaskStatus.Completed, this.i18n),
          projectTaskStatusLabel(ProjectTaskStatus.InProgress, this.i18n),
          projectTaskStatusLabel(ProjectTaskStatus.NotStarted, this.i18n),
        ],
        datasets: [
          {
            label: this.i18n.translate('projectWorkspace.overviewWeeklyTasks'),
            data: [completed, inProgress, planned],
            backgroundColor: this.chartTheme.palette(3),
            borderRadius: 6,
          },
        ],
      },
      options: this.chartTheme.barOptions({
        scales: {
          y: { beginAtZero: true, ticks: { stepSize: 1, color: this.chartTheme.surfaceVariant() }, grid: { color: this.chartTheme.gridColor() } },
        },
      }),
    });
  }

  private async renderBudgetChart(): Promise<void> {
    const lines = this.budgetLines();
    const canvas = this.budgetChartCanvas()?.nativeElement;
    if (!canvas || lines.length === 0) {
      return;
    }

    const chartModule = await this.ensureChartJs();
    const Chart = chartModule.Chart;
    this.budgetChart?.destroy();
    this.budgetChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: lines.map((l) => l.name),
        datasets: [this.chartTheme.doughnutDataset(lines.map((l) => l.planned))],
      },
      options: this.chartTheme.doughnutOptions(),
    });
  }
}
