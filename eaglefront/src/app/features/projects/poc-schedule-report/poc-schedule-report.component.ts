import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProjectListItemDto, ProjectSummaryDto } from '../../../core/models/project.model';
import { ProjectsService } from '../../../core/projects/projects.service';
import { projectDisplayName, resolveProjectWorkspaceError } from '../project.util';
import { bilingualName } from '../project-workspace/project-workspace-tab.util';

interface PocRow {
  project: ProjectListItemDto;
  summary: ProjectSummaryDto;
  recognizedRevenue: number;
  profit: number;
}

@Component({
  selector: 'app-poc-schedule-report',
  imports: [TranslatePipe, DecimalPipe, FormsModule],
  templateUrl: './poc-schedule-report.component.html',
  styleUrl: './poc-schedule-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PocScheduleReportComponent {
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly projectsApi = inject(ProjectsService);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly rows = signal<PocRow[]>([]);
  protected readonly searchQuery = signal('');

  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly filteredRows = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) {
      return this.rows();
    }
    return this.rows().filter((row) => {
      const name = projectDisplayName(row.project, this.i18n.lang()).toLowerCase();
      return name.includes(q) || row.project.code.toLowerCase().includes(q);
    });
  });

  protected readonly totals = computed(() => {
    const items = this.filteredRows();
    return {
      contractValue: items.reduce((s, r) => s + r.project.contractValue, 0),
      actualCost: items.reduce((s, r) => s + r.summary.actualAmount, 0),
      recognizedRevenue: items.reduce((s, r) => s + r.recognizedRevenue, 0),
      avgCompletion:
        items.length === 0
          ? 0
          : Math.round(items.reduce((s, r) => s + r.summary.completionPercentage, 0) / items.length),
      avgMargin:
        items.length === 0
          ? 0
          : Math.round(items.reduce((s, r) => s + (r.summary.marginPercent ?? 0), 0) / items.length),
    };
  });

  constructor() {
    this.load();
  }

  protected projectLabel(project: ProjectListItemDto): string {
    return projectDisplayName(project, this.lang());
  }

  protected managerLabel(project: ProjectListItemDto): string {
    return bilingualName(this.lang(), project.projectManagerNameAr, project.projectManagerNameEn);
  }

  protected setSearch(value: string): void {
    this.searchQuery.set(value);
  }

  protected exportCsv(): void {
    const headers = [
      this.i18n.translate('projectPocSchedule.colProject'),
      this.i18n.translate('projectPocSchedule.colContractValue'),
      this.i18n.translate('projectPocSchedule.colCompletion'),
      this.i18n.translate('projectPocSchedule.colRecognizedRevenue'),
      this.i18n.translate('projectPocSchedule.colActualCost'),
      this.i18n.translate('projectPocSchedule.colProfit'),
      this.i18n.translate('projectPocSchedule.colEac'),
    ];
    const lines = this.filteredRows().map((row) =>
      [
        this.projectLabel(row.project),
        String(row.project.contractValue),
        String(row.summary.completionPercentage),
        String(row.recognizedRevenue),
        String(row.summary.actualAmount),
        String(row.profit),
        String(row.summary.estimateAtCompletion),
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = '\uFEFF' + [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'poc-schedule.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  private load(): void {
    this.loading.set(true);
    this.projectsApi
      .listPaged({ pageNumber: 1, pageSize: 500 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          const projects = result.items ?? [];
          if (projects.length === 0) {
            this.rows.set([]);
            this.loading.set(false);
            return;
          }
          forkJoin(
            projects.map((project) =>
              this.projectsApi.getSummary(project.publicId).pipe(
                map((summary) => this.toPocRow(project, summary)),
                catchError(() => of(this.toPocRow(project, null))),
              ),
            ),
          )
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (items) => {
                this.rows.set(items);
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

  private toPocRow(project: ProjectListItemDto, summary: ProjectSummaryDto | null): PocRow {
    const completion = summary?.completionPercentage ?? project.completionPercentage ?? 0;
    const contractValue = project.contractValue ?? 0;
    const recognizedRevenue = Math.round(contractValue * (completion / 100) * 100) / 100;
    const actualAmount = summary?.actualAmount ?? 0;
    return {
      project,
      summary: summary ?? {
        projectPublicId: project.publicId,
        projectCode: project.code,
        budgetAmount: 0,
        actualAmount,
        committedAmount: 0,
        remainingAmount: 0,
        revenueAmount: 0,
        profitAmount: recognizedRevenue - actualAmount,
        marginPercent: 0,
        completionPercentage: completion,
        estimateAtCompletion: 0,
        estimateToComplete: 0,
        primaryCostCenterPublicId: null,
        costCenterBudget: 0,
        costCenterActual: 0,
        costCenterCommitted: 0,
      },
      recognizedRevenue,
      profit: recognizedRevenue - actualAmount,
    };
  }
}
