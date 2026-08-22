import { isPlatformBrowser } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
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
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of, switchMap, type Observable } from 'rxjs';
import { catchError, finalize, map } from 'rxjs/operators';
import { AccountingReportsService } from '../../../core/accounting/accounting-reports.service';
import { REPORT_VIEW_ALIASES } from '../../../core/accounting/report-permissions';
import { AuthService } from '../../../core/auth/auth.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { CurrencyLookupService } from '../../../core/currencies/currency-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { GeneralLedgerRowDto } from '../../../core/models/account.model';
import type { CodeLookupItem } from '../../../core/models/code-lookup.model';
import type {
  ProjectBudgetLineListItemDto,
  ProjectCostCategoryListItemDto,
  ProjectDetailDto,
  ProjectListItemDto,
  ProjectSubcontractListItemDto,
  ProjectSubcontractValuationListItemDto,
  ProjectSummaryDto,
  ProjectTimesheetDetailDto,
} from '../../../core/models/project.model';
import { ProjectTimesheetApprovalStatus } from '../../../core/models/project.model';
import { PurchaseOrdersService } from '../../../core/purchases/purchase-orders.service';
import { PURCHASE_ORDER_PERMISSIONS } from '../../../core/purchases/purchase-order-permissions';
import { ProjectBudgetLinesService } from '../../../core/projects/project-budget-lines.service';
import { ProjectCostCategoriesService } from '../../../core/projects/project-cost-categories.service';
import { ProjectSubcontractsService } from '../../../core/projects/project-subcontracts.service';
import { ProjectSubcontractValuationsService } from '../../../core/projects/project-subcontract-valuations.service';
import {
  PROJECT_PERMISSIONS,
  PROJECT_SUMMARY_PERMISSIONS,
  authHasProjectPermission,
} from '../../../core/projects/project-permissions';
import { ProjectTimesheetsService } from '../../../core/projects/project-timesheets.service';
import { ProjectsService } from '../../../core/projects/projects.service';
import { ProjectWorkspaceExportMenuComponent } from '../project-workspace/project-workspace-export-menu/project-workspace-export-menu.component';
import { bilingualName, workspaceProjectPublicId } from '../project-workspace/project-workspace-tab.util';
import { projectDisplayName, resolveProjectWorkspaceError } from '../project.util';
import { ChartThemeService } from '../../../core/dashboard/luminous/chart-theme.service';
import { StyleVariantService } from '../../../core/theme/style-variant.service';
import {
  buildMonthlyActualMap,
  buildSourceDetailsByLineId,
  glDateRangeForBuckets,
  type BudgetSourceTransaction,
} from './budget-bva-source.util';

type ChartJsModule = typeof import('chart.js');
type ChartInstance = InstanceType<ChartJsModule['Chart']>;

interface BudgetTableRow {
  line: ProjectBudgetLineListItemDto;
  categoryLabel: string;
  variance: number;
  variancePct: number;
  varianceBarPct: number;
  isOverBudget: boolean;
}

interface MonthBucket {
  key: string;
  label: string;
}

const MONTHLY_CHART_COUNT = 6;

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function lastMonthBuckets(count: number, anchor: Date, lang: string): MonthBucket[] {
  const buckets: MonthBucket[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(anchor.getFullYear(), anchor.getMonth() - offset, 1);
    buckets.push({
      key: monthKey(date),
      label: date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { month: 'short' }).toUpperCase(),
    });
  }
  return buckets;
}

function varianceBarPercent(variance: number, planned: number): number {
  if (planned <= 0) {
    return variance < 0 ? 100 : 0;
  }
  const ratio = Math.abs(variance) / planned;
  return Math.min(100, Math.round(ratio * 100));
}

@Component({
  selector: 'app-budget-vs-actual-committed-report',
  imports: [FormsModule, TranslatePipe, ProjectWorkspaceExportMenuComponent],
  templateUrl: './budget-vs-actual-committed-report.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './budget-vs-actual-committed-report.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetVsActualCommittedReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly budgetApi = inject(ProjectBudgetLinesService);
  private readonly categoriesApi = inject(ProjectCostCategoriesService);
  private readonly timesheetsApi = inject(ProjectTimesheetsService);
  private readonly valuationsApi = inject(ProjectSubcontractValuationsService);
  private readonly subcontractsApi = inject(ProjectSubcontractsService);
  private readonly accountingReportsApi = inject(AccountingReportsService);
  private readonly purchaseOrdersApi = inject(PurchaseOrdersService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);
  private readonly chartTheme = inject(ChartThemeService);
  private readonly styleVariant = inject(StyleVariantService);

  private readonly monthlyChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('monthlyChartCanvas');
  private readonly donutChartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('donutChartCanvas');
  private monthlyChart: ChartInstance | null = null;
  private donutChart: ChartInstance | null = null;
  private chartJs: ChartJsModule | null = null;

  protected readonly loading = signal(true);
  protected readonly projectsLoading = signal(false);
  protected readonly showFilters = signal(false);
  protected readonly searchInput = signal('');
  protected readonly categoryFilterId = signal('');
  protected readonly projectOptions = signal<ProjectListItemDto[]>([]);
  protected readonly selectedProjectPickerId = signal('');
  protected readonly project = signal<ProjectDetailDto | null>(null);
  protected readonly summary = signal<ProjectSummaryDto | null>(null);
  protected readonly lines = signal<ProjectBudgetLineListItemDto[]>([]);
  protected readonly categories = signal<ProjectCostCategoryListItemDto[]>([]);
  protected readonly monthlyActualByKey = signal<Record<string, number>>({});
  protected readonly sourceDetailsByLineId = signal<Record<string, BudgetSourceTransaction[]>>({});
  protected readonly expandedLineId = signal<string | null>(null);
  protected readonly currencies = signal<CodeLookupItem[]>([]);

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly projectPublicId = computed(() => workspaceProjectPublicId(this.route));
  protected readonly needsProjectPicker = computed(() => !this.projectPublicId());

  protected readonly currencyCode = computed(() => {
    const projectCurrencyId = this.project()?.currencyPublicId?.trim();
    if (projectCurrencyId) {
      const match = this.currencies().find((c) => c.publicId === projectCurrencyId);
      if (match?.code?.trim()) {
        return match.code.trim().toUpperCase();
      }
    }
    return this.currencyFormat.defaultCurrencyCode()?.trim().toUpperCase() ?? '';
  });

  protected readonly periodSubtitle = computed(() => {
    const buckets = lastMonthBuckets(MONTHLY_CHART_COUNT, new Date(), this.lang());
    if (buckets.length === 0) {
      return '';
    }
    const first = buckets[0]?.label ?? '';
    const last = buckets[buckets.length - 1]?.label ?? '';
    return this.i18n.translate('budgetVsActualReport.periodRange', { from: first, to: last });
  });

  protected readonly kpiCards = computed(() => {
    const s = this.summary();
    if (!s) {
      return [];
    }
    const budget = s.budgetAmount;
    const actual = s.actualAmount;
    const committed = s.committedAmount;
    const remaining = s.remainingAmount;
    const pct = (value: number, total: number): number => (total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0);

    return [
      { key: 'budget', labelKey: 'budgetVsActualReport.kpiApprovedBudget', value: budget, tone: 'primary', pct: 100 },
      { key: 'actual', labelKey: 'budgetVsActualReport.kpiActualSpending', value: actual, tone: 'tint', pct: pct(actual, budget) },
      { key: 'committed', labelKey: 'budgetVsActualReport.kpiCommitted', value: committed, tone: 'secondary', pct: pct(committed, budget) },
      {
        key: 'variance',
        labelKey: 'budgetVsActualReport.kpiRemainingVariance',
        value: remaining,
        tone: remaining < 0 ? 'error' : 'neutral',
        pct: pct(Math.abs(remaining), budget),
      },
    ];
  });

  protected readonly tableRows = computed((): BudgetTableRow[] => {
    const search = this.searchInput().trim().toLowerCase();
    const categoryFilter = this.categoryFilterId().trim();
    const categoryMap = new Map(this.categories().map((c) => [c.publicId, c]));

    return this.lines()
      .filter((line) => {
        if (categoryFilter && line.costCategoryPublicId !== categoryFilter) {
          return false;
        }
        if (!search) {
          return true;
        }
        const category = categoryMap.get(line.costCategoryPublicId);
        const label = category
          ? bilingualName(this.lang(), category.nameAr, category.nameEn)
          : line.costCategoryCode;
        return `${label} ${line.costCategoryCode}`.toLowerCase().includes(search);
      })
      .map((line) => {
        const category = categoryMap.get(line.costCategoryPublicId);
        const categoryLabel = category
          ? bilingualName(this.lang(), category.nameAr, category.nameEn)
          : line.costCategoryCode;
        const variance = line.plannedAmount - line.actualAmount - line.committedAmount;
        const variancePct = line.plannedAmount === 0 ? 0 : Math.round((variance / line.plannedAmount) * 1000) / 10;
        return {
          line,
          categoryLabel,
          variance,
          variancePct,
          varianceBarPct: varianceBarPercent(variance, line.plannedAmount),
          isOverBudget: variance < 0,
        };
      });
  });

  protected readonly tableTotals = computed(() => {
    const rows = this.tableRows();
    return {
      planned: rows.reduce((sum, row) => sum + row.line.plannedAmount, 0),
      actual: rows.reduce((sum, row) => sum + row.line.actualAmount, 0),
      committed: rows.reduce((sum, row) => sum + row.line.committedAmount, 0),
      variance: rows.reduce((sum, row) => sum + row.variance, 0),
    };
  });

  protected readonly donutCenter = computed(() => {
    const rows = this.tableRows();
    if (rows.length === 0) {
      return { pct: 0, label: '—' };
    }
    const sorted = [...rows].sort((a, b) => b.line.actualAmount - a.line.actualAmount);
    const top = sorted[0];
    const total = rows.reduce((sum, row) => sum + row.line.actualAmount, 0);
    const pct = total > 0 ? Math.round((top.line.actualAmount / total) * 100) : 0;
    return { pct, label: top.categoryLabel };
  });

  protected readonly donutLegend = computed(() => {
    const rows = [...this.tableRows()].sort((a, b) => b.line.actualAmount - a.line.actualAmount);
    const palette = this.chartTheme.palette(3);
    return rows.slice(0, 3).map((row, index) => ({
      label: row.categoryLabel,
      value: row.line.actualAmount,
      color: palette[index % palette.length],
    }));
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.monthlyChart?.destroy();
      this.donutChart?.destroy();
    });

    effect(() => {
      this.styleVariant.variant();
      this.i18n.lang();
      if (this.summary()) {
        this.scheduleCharts();
      }
    });

    this.currencyLookup
      .getLookup()
      .pipe(
        catchError(() => of([] as CodeLookupItem[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.currencies.set(items));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.projectPublicId()) {
        this.load();
      } else {
        this.loading.set(false);
        this.loadProjectOptions();
      }
    });
  }

  protected hasViewPermission(): boolean {
    return (
      authHasProjectPermission(this.auth, PROJECT_SUMMARY_PERMISSIONS.view) ||
      authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.view)
    );
  }

  protected projectOptionLabel(project: ProjectListItemDto): string {
    return projectDisplayName(project, this.lang());
  }

  protected formatMoney(value: number): string {
    const code = this.currencyCode() || null;
    return this.currencyFormat.format(value, code);
  }

  protected onProjectPickerChange(publicId: string): void {
    this.selectedProjectPickerId.set(publicId);
    if (publicId) {
      void this.router.navigate(['/app/projects/budget-vs-actual-committed', publicId]);
    }
  }

  protected toggleFilters(): void {
    this.showFilters.update((value) => !value);
  }

  protected toggleRow(publicId: string): void {
    this.expandedLineId.update((current) => (current === publicId ? null : publicId));
  }

  protected isRowExpanded(publicId: string): boolean {
    return this.expandedLineId() === publicId;
  }

  protected sourceDetailsForLine(publicId: string): BudgetSourceTransaction[] {
    return this.sourceDetailsByLineId()[publicId] ?? [];
  }

  protected load(): void {
    const projectPublicId = this.projectPublicId();
    if (!projectPublicId || !this.hasViewPermission()) {
      return;
    }

    this.loading.set(true);
    this.error.set(null);
    this.expandedLineId.set(null);
    this.sourceDetailsByLineId.set({});

    const monthBuckets = lastMonthBuckets(MONTHLY_CHART_COUNT, new Date(), this.lang());
    const glRange = glDateRangeForBuckets(monthBuckets);

    forkJoin({
      project: this.projectsApi.getByPublicId(projectPublicId),
      summary: this.projectsApi.getSummary(projectPublicId),
      lines: this.budgetApi.list(projectPublicId),
      categories: this.categoriesApi
        .listPaged({ pageNumber: 1, pageSize: 200, isActive: true })
        .pipe(map((p) => p.items)),
      timesheets: this.loadApprovedTimesheets(projectPublicId),
      valuations: this.valuationsApi
        .list(projectPublicId)
        .pipe(catchError(() => of([] as ProjectSubcontractValuationListItemDto[]))),
      agreements: this.subcontractsApi
        .list(projectPublicId)
        .pipe(catchError(() => of([] as ProjectSubcontractListItemDto[]))),
    })
      .pipe(
        switchMap(({ project, summary, lines, categories, timesheets, valuations, agreements }) =>
          forkJoin({
            project: of(project),
            summary: of(summary),
            lines: of(lines),
            categories: of(categories),
            timesheets: of(timesheets),
            valuations: of(valuations),
            agreements: of(agreements),
            glRows: this.loadGeneralLedgerRows(project, summary, glRange.from, glRange.to),
            purchaseOrders: this.loadPurchaseOrders(project),
          }),
        ),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ project, summary, lines, categories, timesheets, valuations, agreements, glRows, purchaseOrders }) => {
          this.project.set(project);
          this.summary.set(summary);
          this.lines.set(lines);
          this.categories.set(categories);
          const sourceContext = {
            lang: this.lang(),
            timesheets,
            valuations,
            agreements,
            glRows,
            purchaseOrders,
          };
          this.sourceDetailsByLineId.set(buildSourceDetailsByLineId(lines, sourceContext));
          this.monthlyActualByKey.set(buildMonthlyActualMap(monthBuckets, timesheets, valuations, glRows));
          this.scheduleCharts();
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  private loadApprovedTimesheets(projectPublicId: string) {
    return this.timesheetsApi.list(projectPublicId, { approvalStatus: ProjectTimesheetApprovalStatus.Approved }).pipe(
      switchMap((items) => {
        if (items.length === 0) {
          return of([] as ProjectTimesheetDetailDto[]);
        }
        return forkJoin(
          items.map((item) =>
            this.timesheetsApi.getByPublicId(projectPublicId, item.publicId).pipe(catchError(() => of(null))),
          ),
        ).pipe(map((details) => details.filter((d): d is ProjectTimesheetDetailDto => d !== null)));
      }),
      catchError(() => of([] as ProjectTimesheetDetailDto[])),
    );
  }

  private loadGeneralLedgerRows(
    project: ProjectDetailDto | null,
    summary: ProjectSummaryDto | null,
    from: string,
    to: string,
  ): Observable<GeneralLedgerRowDto[]> {
    const branchPublicId = project?.branchPublicId?.trim();
    const costCenterPublicId = summary?.primaryCostCenterPublicId?.trim();
    if (!branchPublicId || !costCenterPublicId || !this.hasGeneralLedgerPermission()) {
      return of([]);
    }
    return this.accountingReportsApi
      .getGeneralLedger(branchPublicId, from, to, null, costCenterPublicId)
      .pipe(catchError(() => of([])));
  }

  private loadPurchaseOrders(project: ProjectDetailDto | null) {
    const branchPublicId = project?.branchPublicId?.trim();
    if (!branchPublicId || !this.hasPurchaseOrderPermission()) {
      return of([]);
    }
    return this.purchaseOrdersApi
      .listPaged({ pageNumber: 1, pageSize: 200, branchPublicId })
      .pipe(
        map((p) => p.items),
        catchError(() => of([])),
      );
  }

  private hasGeneralLedgerPermission(): boolean {
    return REPORT_VIEW_ALIASES.some((p) => this.auth.hasPermission(p) || this.auth.tokenHasPermission(p));
  }

  private hasPurchaseOrderPermission(): boolean {
    return (
      this.auth.hasPermission(PURCHASE_ORDER_PERMISSIONS.view) ||
      this.auth.tokenHasPermission(PURCHASE_ORDER_PERMISSIONS.view)
    );
  }

  private loadProjectOptions(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.projectsLoading.set(true);
    this.projectsApi
      .listPaged({ pageNumber: 1, pageSize: 200 })
      .pipe(
        map((p) => p.items),
        finalize(() => this.projectsLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (items) => this.projectOptions.set(items),
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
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
    await Promise.all([this.renderMonthlyChart(), this.renderDonutChart()]);
  }

  private async renderMonthlyChart(): Promise<void> {
    const canvas = this.monthlyChartCanvas()?.nativeElement;
    const summary = this.summary();
    if (!canvas || !summary) {
      return;
    }

    const buckets = lastMonthBuckets(MONTHLY_CHART_COUNT, new Date(), this.lang());
    const actualMap = this.monthlyActualByKey();
    const monthlyBudget = summary.budgetAmount > 0 ? summary.budgetAmount / buckets.length : 0;
    const actualData = buckets.map((bucket) => actualMap[bucket.key] ?? 0);
    const budgetData = buckets.map(() => monthlyBudget);

    const chartModule = await this.ensureChartJs();
    const Chart = chartModule.Chart;
    this.monthlyChart?.destroy();
    this.monthlyChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: buckets.map((bucket) => bucket.label),
        datasets: [
          {
            label: this.i18n.translate('budgetVsActualReport.chartBudget'),
            data: budgetData,
            backgroundColor: this.chartTheme.secondary(),
            borderRadius: 6,
            stack: 'stack',
          },
          {
            ...this.chartTheme.barDataset(
              actualData,
              0,
              this.i18n.translate('budgetVsActualReport.chartActual'),
            ),
            stack: 'stack',
          },
        ],
      },
      options: this.chartTheme.stackedBarOptions({
        scales: {
          x: { stacked: true, grid: { display: false }, ticks: { color: this.chartTheme.surfaceVariant() } },
          y: { stacked: true, beginAtZero: true, grid: { color: this.chartTheme.gridColor() }, ticks: { color: this.chartTheme.surfaceVariant() } },
        },
      }),
    });
  }

  private async renderDonutChart(): Promise<void> {
    const rows = this.tableRows();
    const canvas = this.donutChartCanvas()?.nativeElement;
    if (!canvas || rows.length === 0) {
      return;
    }

    const chartModule = await this.ensureChartJs();
    const Chart = chartModule.Chart;
    this.donutChart?.destroy();
    this.donutChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: rows.map((row) => row.categoryLabel),
        datasets: [this.chartTheme.doughnutDataset(rows.map((row) => row.line.actualAmount))],
      },
      options: {
        ...this.chartTheme.doughnutOptions({ plugins: { legend: { display: false } } }),
        cutout: '72%',
      } as import('chart.js').ChartOptions<'doughnut'>,
    });
  }
}
