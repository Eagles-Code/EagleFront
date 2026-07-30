import { ToastService } from '../../../../../core/ui/toast.service';
import { DecimalPipe, isPlatformBrowser } from '@angular/common';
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
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin, map } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../../../core/forms/form-field-footer.component';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../../../core/forms/reveal-form-validation.util';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../../core/i18n/translate.pipe';
import type {
  ProjectBudgetLineListItemDto,
  ProjectCostCategoryListItemDto,
  ProjectDetailDto,
  ProjectSummaryDto,
} from '../../../../../core/models/project.model';
import { ProjectStatus } from '../../../../../core/models/project.model';
import { ProjectBudgetLinesService } from '../../../../../core/projects/project-budget-lines.service';
import { ProjectCostCategoriesService } from '../../../../../core/projects/project-cost-categories.service';
import {
  PROJECT_BUDGET_LINE_PERMISSIONS,
  authHasProjectPermission,
} from '../../../../../core/projects/project-permissions';
import { ProjectsService } from '../../../../../core/projects/projects.service';
import {
  computeBudgetConsumedPercent,
  deriveProjectHealth,
  projectHealthLabel,
  resolveProjectWorkspaceError,
} from '../../../project.util';
import { bilingualName, workspaceProjectPublicId } from '../../project-workspace-tab.util';
import {
  PROJECT_WORKSPACE_FIELD_ERRORS,
  requiredNonEmptyGuidValidator,
} from '../../project-workspace-form.util';
import { ProjectWorkspaceExportMenuComponent } from '../../project-workspace-export-menu/project-workspace-export-menu.component';

type ChartJsModule = typeof import('chart.js');
type ChartInstance = InstanceType<ChartJsModule['Chart']>;

@Component({
  selector: 'app-project-budget-tab',
  imports: [TranslatePipe, DecimalPipe, ReactiveFormsModule, FormFieldFooterComponent, ProjectWorkspaceExportMenuComponent, RouterLink],
  templateUrl: './project-budget-tab.component.html',
  styleUrl: './project-budget-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectBudgetTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly budgetApi = inject(ProjectBudgetLinesService);
  private readonly categoriesApi = inject(ProjectCostCategoriesService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);

  private readonly barChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('barChartCanvas');
  private readonly donutChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('donutChartCanvas');
  private readonly lineChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('lineChartCanvas');
  private barChart: ChartInstance | null = null;
  private donutChart: ChartInstance | null = null;
  private lineChart: ChartInstance | null = null;
  private chartJs: ChartJsModule | null = null;

  protected readonly fieldErrors = PROJECT_WORKSPACE_FIELD_ERRORS;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly lines = signal<ProjectBudgetLineListItemDto[]>([]);
  protected readonly categories = signal<ProjectCostCategoryListItemDto[]>([]);
  protected readonly summary = signal<ProjectSummaryDto | null>(null);
  protected readonly project = signal<ProjectDetailDto | null>(null);
  protected readonly showModal = signal(false);
  protected readonly editId = signal<string | null>(null);
  protected readonly showFieldErrors = signal(false);

  protected readonly budgetForm = this.fb.nonNullable.group({
    costCategoryPublicId: ['', requiredNonEmptyGuidValidator()],
    description: [''],
    plannedAmount: [0, [Validators.required, Validators.min(0)]],
    actualAmount: [0, [Validators.min(0)]],
    committedAmount: [0, [Validators.min(0)]],
  });

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly projectPublicId = computed(() => workspaceProjectPublicId(this.route));
  protected readonly budgetUsedPct = computed(() => {
    const s = this.summary();
    return s ? computeBudgetConsumedPercent(s.budgetAmount, s.actualAmount, s.completionPercentage) : 0;
  });
  protected readonly budgetHealthText = computed(() => {
    const s = this.summary();
    if (!s) {
      return '—';
    }
    const health = deriveProjectHealth(s.completionPercentage, this.budgetUsedPct(), ProjectStatus.Active);
    return projectHealthLabel(health, this.i18n);
  });
  protected readonly savingsAmount = computed(() => {
    const s = this.summary();
    if (!s) {
      return 0;
    }
    const delta = s.budgetAmount - s.actualAmount;
    return delta > 0 ? delta : 0;
  });
  protected readonly showSavings = computed(() => this.savingsAmount() > 0);
  protected readonly linesPlannedTotal = computed(() =>
    this.lines().reduce((sum, line) => sum + line.plannedAmount, 0),
  );
  protected readonly linesActualTotal = computed(() =>
    this.lines().reduce((sum, line) => sum + line.actualAmount, 0),
  );
  protected readonly linesCommittedTotal = computed(() =>
    this.lines().reduce((sum, line) => sum + line.committedAmount, 0),
  );
  protected readonly contractValue = computed(() => this.project()?.contractValue ?? 0);
  protected readonly showBudgetVarianceNote = computed(() => {
    const contract = this.contractValue();
    const budget = this.summary()?.budgetAmount ?? 0;
    if (contract <= 0 || budget <= 0) {
      return false;
    }
    return Math.abs(contract - budget) > 0.01;
  });
  protected readonly budgetVarianceDelta = computed(() => {
    return this.contractValue() - (this.summary()?.budgetAmount ?? 0);
  });
  protected readonly costCenterLink = computed(() => {
    const id = this.summary()?.primaryCostCenterPublicId;
    return id ? `/app/cost-centers/${id}/edit` : null;
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.barChart?.destroy();
      this.donutChart?.destroy();
      this.lineChart?.destroy();
    });
    this.load();
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_BUDGET_LINE_PERMISSIONS.edit);
  }

  protected categoryLabel(c: ProjectCostCategoryListItemDto): string {
    const name = bilingualName(this.lang(), c.nameAr, c.nameEn);
    return c.code ? `${c.code} — ${name}` : name;
  }

  protected formatMoney(value: number): string {
    return new Intl.NumberFormat(this.lang() === 'ar' ? 'ar-EG' : 'en-US', {
      style: 'decimal',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value);
  }

  protected openCreate(): void {
    this.editId.set(null);
    clearFormValidationReveal(this.showFieldErrors);
    this.budgetForm.controls.costCategoryPublicId.setValidators(requiredNonEmptyGuidValidator());
    this.budgetForm.controls.costCategoryPublicId.updateValueAndValidity({ emitEvent: false });
    this.budgetForm.reset({
      costCategoryPublicId: this.categories()[0]?.publicId ?? '',
      description: '',
      plannedAmount: 0,
      actualAmount: 0,
      committedAmount: 0,
    });
    this.showModal.set(true);
  }

  protected openEdit(line: ProjectBudgetLineListItemDto): void {
    this.editId.set(line.publicId);
    clearFormValidationReveal(this.showFieldErrors);
    this.budgetForm.controls.costCategoryPublicId.clearValidators();
    this.budgetForm.controls.costCategoryPublicId.updateValueAndValidity({ emitEvent: false });
    this.budgetForm.reset({
      costCategoryPublicId: line.costCategoryPublicId,
      description: '',
      plannedAmount: line.plannedAmount,
      actualAmount: line.actualAmount,
      committedAmount: line.committedAmount,
    });
    this.showModal.set(true);
  }

  protected closeModal(): void {
    this.showModal.set(false);
  }

  protected save(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    if (this.budgetForm.invalid) {
      revealFormValidationErrors(this.budgetForm, this.showFieldErrors);
      return;
    }
    const raw = this.budgetForm.getRawValue();
    this.saving.set(true);
    const editId = this.editId();
    const onDone = (): void => {
      this.saving.set(false);
      clearFormValidationReveal(this.showFieldErrors);
      this.showModal.set(false);
      this.load();
    };
    const onFail = (err: unknown): void => {
      this.error.set(resolveProjectWorkspaceError(err, this.i18n));
      this.saving.set(false);
    };
    if (editId) {
      this.budgetApi
        .update(projectPublicId, editId, {
          description: raw.description,
          plannedAmount: raw.plannedAmount,
          actualAmount: raw.actualAmount,
          committedAmount: raw.committedAmount,
        })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({ next: onDone, error: onFail });
      return;
    }
    this.budgetApi
      .create(projectPublicId, {
        costCategoryPublicId: raw.costCategoryPublicId,
        description: raw.description,
        plannedAmount: raw.plannedAmount,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: onDone, error: onFail });
  }

  protected remove(publicId: string): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId || !confirm(this.i18n.translate('projectWorkspace.confirmDelete'))) {
      return;
    }
    this.budgetApi
      .delete(projectPublicId, publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load(), error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)) });
  }

  protected load(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.loading.set(true);
    forkJoin({
      project: this.projectsApi.getByPublicId(projectPublicId),
      summary: this.projectsApi.getSummary(projectPublicId),
      lines: this.budgetApi.list(projectPublicId),
      categories: this.categoriesApi.listPaged({ pageNumber: 1, pageSize: 200, isActive: true }).pipe(map((p) => p.items)),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ project, summary, lines, categories }) => {
          this.project.set(project);
          this.summary.set(summary);
          this.lines.set(lines);
          this.categories.set(categories);
          this.loading.set(false);
          this.scheduleCharts();
        },
        error: (err) => {
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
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
    await Promise.all([this.renderBarChart(), this.renderDonutChart(), this.renderLineChart()]);
  }

  private async renderBarChart(): Promise<void> {
    const lines = this.lines();
    const canvas = this.barChartCanvas()?.nativeElement;
    if (!canvas || lines.length === 0) {
      return;
    }

    const chartModule = await this.ensureChartJs();
    const Chart = chartModule.Chart;
    this.barChart?.destroy();
    this.barChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: lines.map((l) => l.costCategoryCode),
        datasets: [
          {
            label: this.i18n.translate('projectWorkspace.budgetPlanned'),
            data: lines.map((l) => l.plannedAmount),
            backgroundColor: '#1a365d',
          },
          {
            label: this.i18n.translate('projectWorkspace.budgetActual'),
            data: lines.map((l) => l.actualAmount),
            backgroundColor: '#3182ce',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true } },
      },
    });
  }

  private async renderDonutChart(): Promise<void> {
    const lines = this.lines();
    const canvas = this.donutChartCanvas()?.nativeElement;
    if (!canvas || lines.length === 0) {
      return;
    }

    const chartModule = await this.ensureChartJs();
    const Chart = chartModule.Chart;
    this.donutChart?.destroy();
    this.donutChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: lines.map((l) => l.costCategoryCode),
        datasets: [
          {
            data: lines.map((l) => l.plannedAmount),
            backgroundColor: ['#1a365d', '#2c5282', '#3182ce', '#4299e1', '#63b3ed', '#90cdf4'],
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
      },
    });
  }

  private async renderLineChart(): Promise<void> {
    const lines = [...this.lines()].sort((a, b) => a.costCategoryCode.localeCompare(b.costCategoryCode));
    const canvas = this.lineChartCanvas()?.nativeElement;
    if (!canvas || lines.length === 0) {
      return;
    }

    let cumulative = 0;
    const cumulativeActual = lines.map((l) => {
      cumulative += l.actualAmount;
      return cumulative;
    });

    const chartModule = await this.ensureChartJs();
    const Chart = chartModule.Chart;
    this.lineChart?.destroy();
    this.lineChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: lines.map((l) => l.costCategoryCode),
        datasets: [
          {
            label: this.i18n.translate('projectWorkspace.budgetTrend'),
            data: cumulativeActual,
            borderColor: '#1a365d',
            backgroundColor: 'rgb(26 54 93 / 12%)',
            fill: true,
            tension: 0.35,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: { y: { beginAtZero: true } },
      },
    });
  }
}
