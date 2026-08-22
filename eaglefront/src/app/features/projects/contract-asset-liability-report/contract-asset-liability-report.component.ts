import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { ProjectListItemDto, ProjectSummaryDto } from '../../../core/models/project.model';
import { ProjectsService } from '../../../core/projects/projects.service';
import { projectDisplayName, resolveProjectWorkspaceError } from '../project.util';
import { projectWorkspaceAppPath } from '../project-workspace.routes';

interface ContractBalanceRow {
  project: ProjectListItemDto;
  summary: ProjectSummaryDto;
  recognizedRevenue: number;
  billedAmount: number;
  contractAsset: number;
  contractLiability: number;
}

@Component({
  selector: 'app-contract-asset-liability-report',
  imports: [TranslatePipe, DecimalPipe, FormsModule],
  templateUrl: './contract-asset-liability-report.component.html',
  styleUrl: './contract-asset-liability-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractAssetLiabilityReportComponent {
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  private readonly projectsApi = inject(ProjectsService);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly rows = signal<ContractBalanceRow[]>([]);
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
      unbilled: items.reduce((s, r) => s + r.contractAsset, 0),
      deferred: items.reduce((s, r) => s + r.contractLiability, 0),
      net: items.reduce((s, r) => s + r.contractAsset - r.contractLiability, 0),
    };
  });

  constructor() {
    this.load();
  }

  protected projectLabel(project: ProjectListItemDto): string {
    return projectDisplayName(project, this.lang());
  }

  protected setSearch(value: string): void {
    this.searchQuery.set(value);
  }

  protected openProject(publicId: string): void {
    void this.router.navigateByUrl(projectWorkspaceAppPath(publicId, 'overview'));
  }

  protected exportCsv(): void {
    const headers = [
      this.i18n.translate('projectContractBalance.colProject'),
      this.i18n.translate('projectContractBalance.colContractValue'),
      this.i18n.translate('projectContractBalance.colBilled'),
      this.i18n.translate('projectContractBalance.colRecognized'),
      this.i18n.translate('projectContractBalance.colAsset'),
      this.i18n.translate('projectContractBalance.colLiability'),
    ];
    const lines = this.filteredRows().map((row) =>
      [
        this.projectLabel(row.project),
        String(row.project.contractValue),
        String(row.billedAmount),
        String(row.recognizedRevenue),
        String(row.contractAsset),
        String(row.contractLiability),
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(','),
    );
    const csv = '\uFEFF' + [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'contract-asset-liability.csv';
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
                map((summary) => this.toRow(project, summary)),
                catchError(() => of(this.toRow(project, null))),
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

  private toRow(project: ProjectListItemDto, summary: ProjectSummaryDto | null): ContractBalanceRow {
    const completion = summary?.completionPercentage ?? project.completionPercentage ?? 0;
    const contractValue = project.contractValue ?? 0;
    const recognizedRevenue = Math.round(contractValue * (completion / 100) * 100) / 100;
    const billedAmount = summary?.revenueAmount ?? 0;
    const diff = recognizedRevenue - billedAmount;
    return {
      project,
      summary: summary ?? {
        projectPublicId: project.publicId,
        projectCode: project.code,
        budgetAmount: 0,
        actualAmount: 0,
        committedAmount: 0,
        remainingAmount: 0,
        revenueAmount: billedAmount,
        profitAmount: 0,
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
      billedAmount,
      contractAsset: diff > 0 ? diff : 0,
      contractLiability: diff < 0 ? Math.abs(diff) : 0,
    };
  }
}
