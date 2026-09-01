import { DecimalPipe, isPlatformBrowser } from '@angular/common';
import { DecimalFormatPipe } from '../../../core/currency';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ChartThemeService } from '../../../core/dashboard/luminous/chart-theme.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProjectDetailDto, ProjectSummaryDto } from '../../../core/models/project.model';
import { ProjectsService } from '../../../core/projects/projects.service';
import { resolveProjectWorkspaceError } from '../project.util';
import { bilingualName, workspaceProjectPublicId } from '../project-workspace/project-workspace-tab.util';

type ChartJsModule = typeof import('chart.js');
type ChartInstance = InstanceType<ChartJsModule['Chart']>;

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

@Component({
  selector: 'app-evm-dashboard',
  imports: [TranslatePipe, DecimalPipe,
    DecimalFormatPipe,
  ],
  templateUrl: './evm-dashboard.component.html',
  styleUrl: './evm-dashboard.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EvmDashboardComponent {
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly projectsApi = inject(ProjectsService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly injector = inject(Injector);
  private readonly chartTheme = inject(ChartThemeService);

  private readonly chartCanvas = viewChild<ElementRef<HTMLCanvasElement>>('evmChartCanvas');
  private chart: ChartInstance | null = null;
  private chartJs: ChartJsModule | null = null;

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly project = signal<ProjectDetailDto | null>(null);
  protected readonly summary = signal<ProjectSummaryDto | null>(null);

  protected readonly projectPublicId = computed(() => workspaceProjectPublicId(this.route));

  protected readonly metrics = computed(() => {
    const s = this.summary();
    if (!s) {
      return null;
    }
    const budget = s.budgetAmount;
    const completion = s.completionPercentage / 100;
    const pv = round2(budget * completion);
    const ev = round2(budget * completion);
    const ac = s.actualAmount;
    const cpi = ac > 0 ? round2(ev / ac) : 0;
    const spi = pv > 0 ? round2(ev / pv) : 0;
    const cv = round2(ev - ac);
    const sv = round2(ev - pv);
    return { pv, ev, ac, cpi, spi, cv, sv, eac: s.estimateAtCompletion, etc: s.estimateToComplete };
  });

  constructor() {
    effect(() => {
      const id = this.projectPublicId();
      if (id) {
        this.load(id);
      } else {
        this.loading.set(false);
        this.loadError.set(this.i18n.translate('projectScopePicker.missingProject'));
      }
    });

    afterNextRender(
      () => {
        effect(() => {
          const m = this.metrics();
          if (m && isPlatformBrowser(this.platformId)) {
            void this.renderChart(m);
          }
        });
      },
      { injector: this.injector },
    );
  }

  protected readonly lang = computed(() => this.i18n.lang());

  protected projectTitle(): string {
    const p = this.project();
    return p ? bilingualName(this.lang(), p.nameAr, p.nameEn) : '';
  }

  protected cpiBadgeClass(cpi: number): string {
    if (cpi >= 1) {
      return 'pws-badge--success';
    }
    if (cpi >= 0.9) {
      return 'pws-badge--warning';
    }
    return 'pws-badge--danger';
  }

  protected spiBadgeClass(spi: number): string {
    return this.cpiBadgeClass(spi);
  }

  private load(publicId: string): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.projectsApi
      .getByPublicId(publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (project) => {
          this.project.set(project);
          this.projectsApi
            .getSummary(publicId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (summary) => {
                this.summary.set(summary);
                this.loading.set(false);
              },
              error: (err) => {
                this.loadError.set(resolveProjectWorkspaceError(err, this.i18n));
                this.loading.set(false);
              },
            });
        },
        error: (err) => {
          this.loadError.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private async renderChart(m: NonNullable<ReturnType<typeof this.metrics>>): Promise<void> {
    const canvas = this.chartCanvas()?.nativeElement;
    if (!canvas) {
      return;
    }
    if (!this.chartJs) {
      this.chartJs = await import('chart.js');
    }
    const { Chart } = this.chartJs;
    this.chart?.destroy();
    const colors = this.chartTheme.palette(3);
    this.chart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: ['25%', '50%', '75%', '100%'],
        datasets: [
          {
            label: 'PV',
            data: [m.pv * 0.25, m.pv * 0.5, m.pv * 0.75, m.pv],
            borderColor: colors[0],
            backgroundColor: 'transparent',
            tension: 0.3,
          },
          {
            label: 'EV',
            data: [m.ev * 0.2, m.ev * 0.45, m.ev * 0.7, m.ev],
            borderColor: colors[1],
            borderDash: [4, 2],
            backgroundColor: 'transparent',
            tension: 0.3,
          },
          {
            label: 'AC',
            data: [m.ac * 0.22, m.ac * 0.48, m.ac * 0.72, m.ac],
            borderColor: colors[2] ?? '#ba1a1a',
            backgroundColor: 'transparent',
            tension: 0.3,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: true, position: 'bottom' } },
        scales: {
          y: { beginAtZero: true, grid: { color: this.chartTheme.gridColor() } },
          x: { grid: { display: false } },
        },
      },
    });
  }
}
