import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { ProjectListItemDto, ProjectStatusValue } from '../../../core/models/project.model';
import { ProjectStatus } from '../../../core/models/project.model';
import {
  PROJECT_PERMISSIONS,
  PROJECT_SUMMARY_PERMISSIONS,
  authHasProjectPermission,
} from '../../../core/projects/project-permissions';
import { ProjectsService } from '../../../core/projects/projects.service';
import {
  computeBudgetConsumedPercent,
  computeTimelineElapsedPercent,
  deriveProjectHealth,
  formatProjectDate,
  projectDisplayName,
  projectHealthLabel,
  projectManagerDisplayName,
  projectStatusLabel,
  resolveProjectListError,
  type ProjectHealth,
} from '../project.util';

export type ProjectStatusFilter = '' | `${ProjectStatusValue}`;

@Component({
  selector: 'app-project-management',
  imports: [TranslatePipe, RouterLink, DecimalPipe],
  templateUrl: './project-management.component.html',
  styleUrl: './project-management.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ProjectsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();
  private readonly statsRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 12;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly branchFilter = signal('');
  protected readonly statusFilter = signal<ProjectStatusFilter>('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);
  protected readonly statsLoading = signal(false);
  protected readonly rows = signal<ProjectListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly budgetByProjectId = signal<Record<string, number>>({});

  protected readonly statTotal = signal<number | null>(null);
  protected readonly statInProgress = signal<number | null>(null);
  protected readonly statAtRisk = signal<number | null>(null);
  protected readonly statRecentlyCompleted = signal<number | null>(null);

  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.rows();
    if (total === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    if (n <= 0) {
      return [];
    }
    return Array.from({ length: n }, (_, i) => i + 1);
  });

  protected readonly statusOptions = [
    { value: '', labelKey: 'projectManagement.filterStatusAll' },
    { value: String(ProjectStatus.Draft), labelKey: 'projectManagement.statusDraft' },
    { value: String(ProjectStatus.Active), labelKey: 'projectManagement.statusActive' },
    { value: String(ProjectStatus.OnHold), labelKey: 'projectManagement.statusOnHold' },
    { value: String(ProjectStatus.Completed), labelKey: 'projectManagement.statusCompleted' },
    { value: String(ProjectStatus.Closed), labelKey: 'projectManagement.statusClosed' },
    { value: String(ProjectStatus.Cancelled), labelKey: 'projectManagement.statusCancelled' },
  ] as const;

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('projectManagement.noPermission'), 'project-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);
          const statusRaw = this.statusFilter();
          const status = statusRaw ? (Number(statusRaw) as ProjectStatusValue) : null;
          const branchId = this.branchFilter().trim() || null;
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              branchPublicId: branchId,
              status,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          const items = pr.items ?? [];
          this.rows.set(items);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
          this.loadBudgetPercents(items);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.budgetByProjectId.set({});
          this.error.set(resolveProjectListError(err, this.i18n));
        },
      });

    this.statsRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.statsLoading.set(true);
          const base = this.buildStatsListQuery();
          return forkJoin({
            total: this.api.listPaged(base),
            active: this.api.listPaged({ ...base, status: ProjectStatus.Active }),
            onHold: this.api.listPaged({ ...base, status: ProjectStatus.OnHold }),
            completed: this.api.listPaged({ ...base, status: ProjectStatus.Completed }),
            activeSample: this.api
              .listPaged({ ...this.buildStatsListQuery(), pageSize: 100, status: ProjectStatus.Active })
              .pipe(catchError(() => of({ items: [], totalCount: 0, totalPages: 0, pageNumber: 1, pageSize: 100 }))),
          }).pipe(
            catchError(() => EMPTY),
            finalize(() => this.statsLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ total, active, onHold, completed, activeSample }) => {
          this.statTotal.set(total.totalCount ?? 0);
          this.statInProgress.set(active.totalCount ?? 0);
          this.statRecentlyCompleted.set(completed.totalCount ?? 0);
          let unhealthyActive = 0;
          for (const row of activeSample.items ?? []) {
            const timeline = computeTimelineElapsedPercent(row.plannedStartDate, row.plannedEndDate);
            const health = deriveProjectHealth(row.completionPercentage, timeline, row.status);
            if (health !== 'healthy') {
              unhealthyActive += 1;
            }
          }
          this.statAtRisk.set((onHold.totalCount ?? 0) + unhealthyActive);
        },
        error: () => {
          this.statTotal.set(null);
          this.statInProgress.set(null);
          this.statAtRisk.set(null);
          this.statRecentlyCompleted.set(null);
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.view);
  }

  protected hasCreatePermission(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.create);
  }

  protected hasEditPermission(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_PERMISSIONS.edit);
  }

  protected hasSummaryPermission(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_SUMMARY_PERMISSIONS.view);
  }

  protected displayName(row: ProjectListItemDto): string {
    return projectDisplayName(row, this.i18n.lang());
  }

  protected statusLabel(row: ProjectListItemDto): string {
    return projectStatusLabel(row.status, this.i18n);
  }

  protected startDateLabel(row: ProjectListItemDto): string {
    return formatProjectDate(row.plannedStartDate, this.i18n.lang());
  }

  protected endDateLabel(row: ProjectListItemDto): string {
    return formatProjectDate(row.plannedEndDate, this.i18n.lang());
  }

  protected timelinePercent(row: ProjectListItemDto): number {
    return computeTimelineElapsedPercent(row.plannedStartDate, row.plannedEndDate) ?? 0;
  }

  protected budgetPercent(row: ProjectListItemDto): number {
    const fromSummary = this.budgetByProjectId()[row.publicId];
    if (fromSummary !== undefined) {
      return fromSummary;
    }
    return Math.min(100, Math.max(0, row.completionPercentage));
  }

  protected completionLabel(row: ProjectListItemDto): string {
    return `${row.completionPercentage.toFixed(0)}%`;
  }

  protected remainingTasksLabel(row: ProjectListItemDto): string {
    const remaining = Math.max(0, 100 - row.completionPercentage);
    return `${Math.round(remaining)}%`;
  }

  protected managerInitial(row: ProjectListItemDto): string {
    const name = projectManagerDisplayName(row, this.i18n.lang());
    const trimmed = name.trim();
    return trimmed.slice(0, 2) || '—';
  }

  protected managerDisplay(row: ProjectListItemDto): string {
    const name = projectManagerDisplayName(row, this.i18n.lang());
    return name || '—';
  }

  protected projectSubtitle(row: ProjectListItemDto): string {
    return row.code?.trim() || this.statusLabel(row);
  }

  protected cardHealth(row: ProjectListItemDto): ProjectHealth {
    return deriveProjectHealth(
      row.completionPercentage,
      computeTimelineElapsedPercent(row.plannedStartDate, row.plannedEndDate),
      row.status,
    );
  }

  protected healthLabel(row: ProjectListItemDto): string {
    return projectHealthLabel(this.cardHealth(row), this.i18n);
  }

  protected statDisplay(v: number | null): string {
    if (v === null || this.statsLoading()) {
      return '—';
    }
    return String(v);
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/projects/new');
  }

  protected openEdit(row: ProjectListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/projects', row.publicId, 'edit']);
  }

  protected openWorkspace(row: ProjectListItemDto): void {
    void this.router.navigate(['/app/projects', row.publicId, 'overview']);
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.searchQuery.set(this.searchInput());
      this.pageIndex.set(0);
      this.refreshData();
    }, 350);
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onStatusChange(value: string): void {
    this.statusFilter.set(value as ProjectStatusFilter);
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.branchFilter.set('');
    this.statusFilter.set('');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  protected branchOptionLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  private ensureUserThenLoad(): void {
    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])))
      .subscribe((items) => this.branches.set(items));

    const load = () => {
      if (this.hasViewPermission()) {
        this.refreshData();
      }
    };
    const u = this.auth.user();
    if (u?.permissions?.length) {
      load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: load,
      error: load,
    });
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.requestStats();
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }

  private requestStats(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.statsRequest.next();
  }

  private buildStatsListQuery(overrides: { pageSize?: number; status?: ProjectStatusValue | null } = {}) {
    const statusRaw = overrides.status !== undefined ? overrides.status : null;
    return {
      pageNumber: 1,
      pageSize: overrides.pageSize ?? 1,
      search: this.searchQuery() || null,
      branchPublicId: this.branchFilter().trim() || null,
      ...(statusRaw !== null && statusRaw !== undefined ? { status: statusRaw } : {}),
    };
  }

  private loadBudgetPercents(items: ProjectListItemDto[]): void {
    if (!items.length) {
      this.budgetByProjectId.set({});
      return;
    }
    if (!this.hasSummaryPermission()) {
      const fallback: Record<string, number> = {};
      for (const row of items) {
        fallback[row.publicId] = Math.min(100, Math.max(0, row.completionPercentage));
      }
      this.budgetByProjectId.set(fallback);
      return;
    }
    forkJoin(
      items.map((row) =>
        this.api.getSummary(row.publicId).pipe(
          catchError(() => of(null)),
          switchMap((summary) =>
            of({
              id: row.publicId,
              pct: summary
                ? computeBudgetConsumedPercent(
                    summary.budgetAmount,
                    summary.actualAmount,
                    row.completionPercentage,
                  )
                : row.completionPercentage,
            }),
          ),
        ),
      ),
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((results) => {
        const map: Record<string, number> = {};
        for (const r of results) {
          map[r.id] = r.pct;
        }
        this.budgetByProjectId.set(map);
      });
  }
}
