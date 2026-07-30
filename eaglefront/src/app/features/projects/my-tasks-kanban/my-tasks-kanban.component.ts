import { ToastService } from '../../../core/ui/toast.service';
import { CdkDragDrop, DragDropModule, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { TokenStore } from '../../../core/auth/token-store.service';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { MyProjectTaskListItemDto, ProjectListItemDto, ProjectTaskListItemDto } from '../../../core/models/project.model';
import { ProjectStatus, ProjectTaskPriority, ProjectTaskStatus } from '../../../core/models/project.model';
import type { ProjectTaskPriorityValue, ProjectTaskStatusValue } from '../../../core/models/project.model';
import { ProjectTasksService } from '../../../core/projects/project-tasks.service';
import { ProjectsService } from '../../../core/projects/projects.service';
import { PROJECT_TASK_PERMISSIONS, authHasProjectPermission } from '../../../core/projects/project-permissions';
import {
  formatProjectDate,
  projectTaskPriorityLabel,
  projectTaskStatusLabel,
  resolveMyTasksError,
} from '../project.util';
import { bilingualName } from '../project-workspace/project-workspace-tab.util';

interface KanbanColumn {
  status: number;
  tasks: MyProjectTaskListItemDto[];
  connectedTo: string[];
}

interface TaskPatch {
  status?: MyProjectTaskListItemDto['status'];
  startDate?: string | null;
  completionPercentage?: number;
}

@Component({
  selector: 'app-my-tasks-kanban',
  imports: [TranslatePipe, DecimalPipe, DragDropModule],
  templateUrl: './my-tasks-kanban.component.html',
  styleUrl: './my-tasks-kanban.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyTasksKanbanComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(ProjectTasksService);
  private readonly projectsApi = inject(ProjectsService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly tasks = signal<MyProjectTaskListItemDto[]>([]);
  protected readonly columns = signal<KanbanColumn[]>([]);
  protected readonly searchQuery = signal('');
  protected readonly filterStatus = signal<number | 'all'>('all');
  protected readonly filterPriority = signal<number | 'all'>('all');
  protected readonly showFilters = signal(false);

  private boardSnapshot: KanbanColumn[] = [];
  private searchDebounce: ReturnType<typeof setTimeout> | null = null;

  protected readonly statusColumns = [
    ProjectTaskStatus.NotStarted,
    ProjectTaskStatus.InProgress,
    ProjectTaskStatus.OnHold,
    ProjectTaskStatus.Completed,
  ];
  protected readonly taskPriorities = [
    ProjectTaskPriority.Low,
    ProjectTaskPriority.Medium,
    ProjectTaskPriority.High,
    ProjectTaskPriority.Critical,
  ];
  protected readonly taskStatuses = [
    ProjectTaskStatus.NotStarted,
    ProjectTaskStatus.InProgress,
    ProjectTaskStatus.OnHold,
    ProjectTaskStatus.Completed,
    ProjectTaskStatus.Cancelled,
  ];
  protected readonly TaskStatus = ProjectTaskStatus;

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly hasTasks = computed(() => this.tasks().length > 0);

  constructor() {
    this.load();
  }

  protected taskName(t: MyProjectTaskListItemDto): string {
    return bilingualName(this.lang(), t.nameAr, t.nameEn);
  }

  protected projectName(t: MyProjectTaskListItemDto): string {
    const name = bilingualName(this.lang(), t.projectNameAr, t.projectNameEn);
    return name || t.projectCode;
  }

  protected assigneeName(t: MyProjectTaskListItemDto): string {
    const name = bilingualName(this.lang(), t.assignedEmployeeNameAr, t.assignedEmployeeNameEn);
    return name || this.i18n.translate('projectWorkspace.taskUnassigned');
  }

  protected assigneeInitials(t: MyProjectTaskListItemDto): string {
    const name = this.assigneeName(t);
    if (name === this.i18n.translate('projectWorkspace.taskUnassigned')) {
      return '?';
    }
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
      return '?';
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  protected columnLabel(status: number): string {
    switch (status) {
      case ProjectTaskStatus.NotStarted:
        return this.i18n.translate('myTasks.columnPending');
      case ProjectTaskStatus.InProgress:
        return this.i18n.translate('myTasks.columnInProgress');
      case ProjectTaskStatus.OnHold:
        return this.i18n.translate('myTasks.columnUnderReview');
      case ProjectTaskStatus.Completed:
        return this.i18n.translate('myTasks.columnCompleted');
      default:
        return projectTaskStatusLabel(status as never, this.i18n);
    }
  }

  protected statusLabel(status: number): string {
    return projectTaskStatusLabel(status as never, this.i18n);
  }

  protected priorityLabel(priority: number): string {
    return projectTaskPriorityLabel(priority as never, this.i18n);
  }

  protected priorityBadgeClass(priority: number): string {
    switch (priority) {
      case ProjectTaskPriority.Critical:
      case ProjectTaskPriority.High:
        return 'pws-badge--danger';
      case ProjectTaskPriority.Medium:
        return 'pws-badge--warning';
      default:
        return 'pws-badge--muted';
    }
  }

  protected statusDotClass(status: number): string {
    switch (status) {
      case ProjectTaskStatus.InProgress:
        return 'pws-kanban__dot--progress';
      case ProjectTaskStatus.OnHold:
        return 'pws-kanban__dot--hold';
      case ProjectTaskStatus.Completed:
        return 'pws-kanban__dot--done';
      default:
        return 'pws-kanban__dot--todo';
    }
  }

  protected columnMutedClass(status: number): string {
    return status === ProjectTaskStatus.Completed ? 'my-tasks-kanban__col--done' : '';
  }

  protected progressBarClass(task: MyProjectTaskListItemDto): string {
    const pct = task.completionPercentage;
    if (pct >= 100) {
      return 'pws-progress__bar--done';
    }
    if (task.priority === ProjectTaskPriority.Critical || task.priority === ProjectTaskPriority.High) {
      return 'pws-progress__bar--danger';
    }
    if (pct < 35) {
      return 'pws-progress__bar--warning';
    }
    return '';
  }

  protected dueDateLabel(task: MyProjectTaskListItemDto): string {
    const value = task.finishDate;
    if (!value?.trim()) {
      return '—';
    }
    if (task.status === ProjectTaskStatus.Completed) {
      return this.i18n.translate('myTasks.completedOn', {
        date: formatProjectDate(value, this.lang()),
      });
    }
    const today = this.todayIso();
    const tomorrow = this.addDaysIso(today, 1);
    const dateKey = value.slice(0, 10);
    if (dateKey === today) {
      return this.i18n.translate('myTasks.dueToday');
    }
    if (dateKey === tomorrow) {
      return this.i18n.translate('myTasks.dueTomorrow');
    }
    return formatProjectDate(value, this.lang());
  }

  protected onSearchChange(value: string): void {
    this.searchQuery.set(value);
    if (this.searchDebounce) {
      clearTimeout(this.searchDebounce);
    }
    this.searchDebounce = setTimeout(() => this.load(), 300);
  }

  protected onFilterStatusChange(raw: string): void {
    this.filterStatus.set(raw === 'all' ? 'all' : Number(raw));
    this.load();
  }

  protected onFilterPriorityChange(raw: string): void {
    this.filterPriority.set(raw === 'all' ? 'all' : Number(raw));
    this.load();
  }

  protected toggleFilters(): void {
    this.showFilters.update((v) => !v);
  }

  protected columnId(status: number): string {
    return `my-task-status-${status}`;
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_TASK_PERMISSIONS.edit);
  }

  protected drop(event: CdkDragDrop<MyProjectTaskListItemDto[]>, targetStatus: number): void {
    if (!this.canEdit()) {
      return;
    }
    const cols = this.columns();
    const targetCol = cols.find((c) => c.status === targetStatus);
    if (!targetCol) {
      return;
    }

    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
      this.columns.set([...cols]);
      return;
    }

    this.boardSnapshot = cols.map((c) => ({ ...c, tasks: [...c.tasks] }));
    transferArrayItem(
      event.previousContainer.data,
      event.container.data,
      event.previousIndex,
      event.currentIndex,
    );
    this.columns.set([...cols]);

    const moved = targetCol.tasks[event.currentIndex];
    if (!moved) {
      return;
    }

    const patch: TaskPatch = { status: targetStatus as ProjectTaskStatusValue };
    if (targetStatus === ProjectTaskStatus.InProgress && !moved.startDate) {
      patch.startDate = this.todayIso();
    }
    if (targetStatus === ProjectTaskStatus.Completed) {
      patch.completionPercentage = 100;
    }

    this.patchTask(moved, patch, () => {
      this.columns.set(this.boardSnapshot);
    });
  }

  protected load(): void {
    this.loading.set(true);
    const status = this.filterStatus();
    const priority = this.filterPriority();
    const query = {
      search: this.searchQuery().trim() || null,
      status: status === 'all' ? null : (status as ProjectTaskStatusValue),
      priority: priority === 'all' ? null : (priority as ProjectTaskPriorityValue),
    };

    this.api
      .listMyTasks(query)
      .pipe(
        switchMap((items) =>
          items.length > 0 ? of(items) : this.loadMyTasksFallback(query),
        ),
        catchError((err) => {
          if (this.shouldUseClientFallback(err)) {
            return this.loadMyTasksFallback(query);
          }
          throw err;
        }),
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (items) => {
          this.tasks.set(items);
          this.syncKanbanColumns();
        },
        error: (err) => this.error.set(resolveMyTasksError(err, this.i18n)),
      });
  }

  private shouldUseClientFallback(err: unknown): boolean {
    return err instanceof HttpErrorResponse && (err.status === 404 || err.status === 0);
  }

  private loadMyTasksFallback(query: {
    search: string | null;
    status: ProjectTaskStatusValue | null;
    priority: ProjectTaskPriorityValue | null;
  }) {
    const branchPublicId = this.tokenStore.getBranchPublicId();
    return this.projectsApi
      .listPaged({
        pageNumber: 1,
        pageSize: 100,
        branchPublicId: branchPublicId ?? undefined,
      })
      .pipe(
        switchMap((page) => {
          const projects = (page.items ?? []).filter(
            (project) =>
              project.status !== ProjectStatus.Closed && project.status !== ProjectStatus.Cancelled,
          );
          if (projects.length === 0) {
            return of([] as MyProjectTaskListItemDto[]);
          }
          return forkJoin(
            projects.map((project) =>
              this.api.list(project.publicId).pipe(
                map((tasks) => this.mapFallbackTasks(tasks, project)),
                catchError(() => of([] as MyProjectTaskListItemDto[])),
              ),
            ),
          ).pipe(map((groups) => this.applyFallbackFilters(groups.flat(), query)));
        }),
      );
  }

  private mapFallbackTasks(tasks: ProjectTaskListItemDto[], project: ProjectListItemDto): MyProjectTaskListItemDto[] {
    const user = this.auth.user();

    return tasks
      .filter((task) => task.status !== ProjectTaskStatus.Cancelled)
      .filter((task) => this.isTaskAssignedToCurrentUser(task, user))
      .map((task) => ({
        ...task,
        projectCode: project.code,
        projectNameAr: project.nameAr,
        projectNameEn: project.nameEn,
      }));
  }

  private isTaskAssignedToCurrentUser(
    task: ProjectTaskListItemDto,
    user: ReturnType<AuthService['user']>,
  ): boolean {
    if (!task.assignedEmployeePublicId) {
      return false;
    }

    const assigneeAr = task.assignedEmployeeNameAr?.trim() ?? '';
    const assigneeEn = task.assignedEmployeeNameEn?.trim() ?? '';
    const userAr = user?.fullNameAr?.trim() ?? '';
    const userEn = user?.fullNameEn?.trim() ?? '';

    if (userAr && assigneeAr && this.namesMatch(userAr, assigneeAr)) {
      return true;
    }
    if (userEn && assigneeEn && this.namesMatch(userEn, assigneeEn)) {
      return true;
    }

    return false;
  }

  private namesMatch(left: string, right: string): boolean {
    const a = left.trim().toLowerCase();
    const b = right.trim().toLowerCase();
    if (!a || !b) {
      return false;
    }
    if (a === b) {
      return true;
    }
    return a.includes(b) || b.includes(a);
  }

  private applyFallbackFilters(
    tasks: MyProjectTaskListItemDto[],
    query: {
      search: string | null;
      status: ProjectTaskStatusValue | null;
      priority: ProjectTaskPriorityValue | null;
    },
  ): MyProjectTaskListItemDto[] {
    let items = tasks;
    if (query.status !== null) {
      items = items.filter((t) => t.status === query.status);
    }
    if (query.priority !== null) {
      items = items.filter((t) => t.priority === query.priority);
    }
    const q = query.search?.trim().toLowerCase();
    if (q) {
      items = items.filter((t) => {
        const haystack = [
          t.nameAr,
          t.nameEn,
          t.projectCode,
          t.projectNameAr,
          t.projectNameEn,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
    }
    return items.sort((a, b) => {
      const aDate = a.finishDate ?? '';
      const bDate = b.finishDate ?? '';
      if (!aDate && bDate) {
        return 1;
      }
      if (aDate && !bDate) {
        return -1;
      }
      if (aDate !== bDate) {
        return aDate.localeCompare(bDate);
      }
      return a.nameEn.localeCompare(b.nameEn);
    });
  }

  private patchTask(task: MyProjectTaskListItemDto, patch: TaskPatch, onError?: () => void): void {
    this.saving.set(true);
    this.api
      .getByPublicId(task.projectPublicId, task.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.api
            .update(task.projectPublicId, task.publicId, {
              nameAr: detail.nameAr,
              nameEn: detail.nameEn,
              description: detail.description,
              estimatedHours: detail.estimatedHours,
              actualHours: detail.actualHours,
              estimatedCost: detail.estimatedCost,
              actualCost: detail.actualCost,
              assignedEmployeePublicId: detail.assignedEmployeePublicId,
              priority: detail.priority,
              status: patch.status ?? detail.status,
              completionPercentage: patch.completionPercentage ?? detail.completionPercentage,
              startDate: patch.startDate !== undefined ? patch.startDate : detail.startDate,
              finishDate: detail.finishDate,
            })
            .pipe(
              finalize(() => this.saving.set(false)),
              takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
              next: () => this.load(),
              error: (err) => {
                onError?.();
                this.error.set(resolveMyTasksError(err, this.i18n));
              },
            });
        },
        error: (err) => {
          this.saving.set(false);
          onError?.();
          this.error.set(resolveMyTasksError(err, this.i18n));
        },
      });
  }

  private syncKanbanColumns(): void {
    const ids = this.statusColumns.map((s) => this.columnId(s));
    const tasks = this.tasks();
    const cols: KanbanColumn[] = this.statusColumns.map((status, index) => ({
      status,
      tasks: tasks.filter((t) => t.status === status),
      connectedTo: ids.filter((_, i) => i !== index),
    }));
    this.columns.set(cols);
  }

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private addDaysIso(iso: string, days: number): string {
    const d = new Date(iso);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }
}
