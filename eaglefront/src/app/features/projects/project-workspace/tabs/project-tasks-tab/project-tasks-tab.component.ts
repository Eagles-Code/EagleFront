import { ToastService } from '../../../../../core/ui/toast.service';
import { CdkDragDrop, DragDropModule, moveItemInArray, transferArrayItem } from '@angular/cdk/drag-drop';
import { DecimalPipe } from '@angular/common';
import { createToastErrorSignal } from '../../../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppDateInputComponent } from '../../../../../core/forms';
import { ActivatedRoute } from '@angular/router';
import {finalize, startWith } from 'rxjs/operators';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../../../core/forms/form-field-footer.component';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../../../core/forms/reveal-form-validation.util';
import { EmployeesService } from '../../../../../core/hr/employees.service';
import { I18nService } from '../../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../../core/i18n/translate.pipe';
import type { EmployeeLookupItemDto } from '../../../../../core/models/employee.model';
import type {
  ProjectDetailDto,
  ProjectTaskDetailDto,
  ProjectTaskListItemDto,
  ProjectWorkItemTreeNodeDto,
} from '../../../../../core/models/project.model';
import { ProjectTaskPriority, ProjectTaskStatus } from '../../../../../core/models/project.model';
import type { ProjectTaskPriorityValue, ProjectTaskStatusValue } from '../../../../../core/models/project.model';
import { ProjectTasksService } from '../../../../../core/projects/project-tasks.service';
import { ProjectWorkItemsService } from '../../../../../core/projects/project-work-items.service';
import { ProjectsService } from '../../../../../core/projects/projects.service';
import { PROJECT_TASK_PERMISSIONS, authHasProjectPermission } from '../../../../../core/projects/project-permissions';
import {
  formatProjectDate,
  projectTaskPriorityLabel,
  projectTaskStatusLabel,
  resolveProjectWorkspaceError,
} from '../../../project.util';
import { bilingualName, workspaceProjectPublicId } from '../../project-workspace-tab.util';
import {
  PROJECT_WORKSPACE_FIELD_ERRORS,
  arabicNameValidators,
  englishNameValidators,
  finishAfterStartValidator,
  requiredNonEmptyGuidValidator,
} from '../../project-workspace-form.util';

interface KanbanColumn {
  status: number;
  tasks: ProjectTaskListItemDto[];
  connectedTo: string[];
}

interface WorkItemOption {
  publicId: string;
  label: string;
}

interface CalendarSection {
  key: string;
  label: string;
  tasks: ProjectTaskListItemDto[];
}

type TaskModalMode = 'create' | 'edit';

@Component({
  selector: 'app-project-tasks-tab',
  imports: [TranslatePipe, DecimalPipe, ReactiveFormsModule, FormFieldFooterComponent, DragDropModule,
    AppDateInputComponent,
  ],
  templateUrl: './project-tasks-tab.component.html',
  styleUrl: './project-tasks-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectTasksTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProjectTasksService);
  private readonly workItemsApi = inject(ProjectWorkItemsService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly employeesApi = inject(EmployeesService);

  protected readonly fieldErrors = PROJECT_WORKSPACE_FIELD_ERRORS;
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly tasks = signal<ProjectTaskListItemDto[]>([]);
  protected readonly project = signal<ProjectDetailDto | null>(null);
  protected readonly columns = signal<KanbanColumn[]>([]);
  /** Alias for kanban template binding (same signal as `columns`). */
  protected readonly displayColumns = this.columns;
  protected readonly workItemOptions = signal<WorkItemOption[]>([]);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly viewMode = signal<'kanban' | 'list' | 'calendar'>('kanban');
  protected readonly searchQuery = signal('');
  protected readonly filterStatus = signal<number | 'all'>('all');
  protected readonly filterPriority = signal<number | 'all'>('all');
  protected readonly showModal = signal(false);
  protected readonly modalMode = signal<TaskModalMode>('create');
  protected readonly editingTaskId = signal<string | null>(null);
  protected readonly showFieldErrors = signal(false);
  protected formWorkItemLabel = '';

  protected readonly taskForm = this.fb.nonNullable.group(
    {
      workItemPublicId: ['', requiredNonEmptyGuidValidator()],
      nameAr: ['', arabicNameValidators()],
      nameEn: ['', englishNameValidators()],
      assignedEmployeePublicId: [''],
      startDate: [''],
      finishDate: [''],
      priority: [ProjectTaskPriority.Medium as ProjectTaskPriorityValue, Validators.required],
      status: [ProjectTaskStatus.NotStarted as ProjectTaskStatusValue, Validators.required],
      completionPercentage: [0, [Validators.min(0), Validators.max(100)]],
    },
    { validators: finishAfterStartValidator() },
  );

  protected readonly startDateValue = toSignal(
    this.taskForm.controls.startDate.valueChanges.pipe(startWith(this.taskForm.controls.startDate.value)),
    { initialValue: this.taskForm.controls.startDate.value },
  );

  private boardSnapshot: KanbanColumn[] = [];
  private branchPublicId = '';

  protected readonly lang = computed(() => this.i18n.lang());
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

  protected readonly filteredTasks = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    let items = this.tasks();
    const status = this.filterStatus();
    if (status !== 'all') {
      items = items.filter((t) => t.status === status);
    }
    const priority = this.filterPriority();
    if (priority !== 'all') {
      items = items.filter((t) => t.priority === priority);
    }
    if (!q) {
      return items;
    }
    return items.filter((t) => {
      const name = this.taskName(t).toLowerCase();
      const workItem = this.workItemName(t).toLowerCase();
      const assignee = this.assigneeName(t).toLowerCase();
      return name.includes(q) || workItem.includes(q) || assignee.includes(q);
    });
  });

  protected readonly calendarSections = computed(() => this.buildCalendarSections(this.filteredTasks()));
  protected readonly projectLabel = computed(() => {
    const p = this.project();
    if (!p) {
      return '';
    }
    const name = bilingualName(this.lang(), p.nameAr, p.nameEn);
    return p.code ? `${p.code} — ${name}` : name;
  });

  constructor() {
    this.taskForm.controls.startDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.taskForm.updateValueAndValidity({ emitEvent: false }));
    this.taskForm.controls.finishDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.taskForm.updateValueAndValidity({ emitEvent: false }));
    this.taskForm.controls.status.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((status) => this.syncCompletionWithStatus(status));
    this.load();
  }

  protected taskName(t: ProjectTaskListItemDto): string {
    return bilingualName(this.lang(), t.nameAr, t.nameEn);
  }

  protected workItemName(t: ProjectTaskListItemDto): string {
    const name = bilingualName(this.lang(), t.workItemNameAr, t.workItemNameEn);
    return name || this.i18n.translate('projectWorkspace.tasksProjectRoot');
  }

  protected assigneeName(t: ProjectTaskListItemDto): string {
    const name = bilingualName(this.lang(), t.assignedEmployeeNameAr, t.assignedEmployeeNameEn);
    return name || this.i18n.translate('projectWorkspace.taskUnassigned');
  }

  protected assigneeInitials(t: ProjectTaskListItemDto): string {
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

  protected statusLabel(status: number): string {
    return projectTaskStatusLabel(status as never, this.i18n);
  }

  protected priorityLabel(priority: number): string {
    return projectTaskPriorityLabel(priority as never, this.i18n);
  }

  protected employeeLabel(employee: EmployeeLookupItemDto): string {
    return bilingualName(this.lang(), employee.displayNameAr, employee.displayNameEn) || employee.employeeCode;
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

  protected progressBarClass(pct: number): string {
    if (pct >= 100) {
      return 'pws-progress__bar--done';
    }
    if (pct < 35) {
      return 'pws-progress__bar--danger';
    }
    if (pct < 70) {
      return 'pws-progress__bar--warning';
    }
    return '';
  }

  protected formatDate(value: string | null | undefined): string {
    return formatProjectDate(value, this.lang());
  }

  protected onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.syncKanbanColumns();
  }

  protected onFilterStatusChange(raw: string): void {
    this.filterStatus.set(raw === 'all' ? 'all' : Number(raw));
    this.syncKanbanColumns();
  }

  protected onFilterPriorityChange(raw: string): void {
    this.filterPriority.set(raw === 'all' ? 'all' : Number(raw));
    this.syncKanbanColumns();
  }

  protected columnId(status: number): string {
    return `task-status-${status}`;
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_TASK_PERMISSIONS.edit);
  }

  protected canStart(task: ProjectTaskListItemDto): boolean {
    return (
      this.canEdit() &&
      (task.status === ProjectTaskStatus.NotStarted || task.status === ProjectTaskStatus.OnHold)
    );
  }

  protected openCreate(): void {
    this.modalMode.set('create');
    this.editingTaskId.set(null);
    clearFormValidationReveal(this.showFieldErrors);
    this.taskForm.controls.workItemPublicId.setValidators(requiredNonEmptyGuidValidator());
    this.taskForm.controls.workItemPublicId.updateValueAndValidity({ emitEvent: false });
    this.taskForm.reset({
      workItemPublicId: this.defaultWorkItemId(),
      nameAr: '',
      nameEn: '',
      assignedEmployeePublicId: '',
      startDate: '',
      finishDate: '',
      priority: ProjectTaskPriority.Medium,
      status: ProjectTaskStatus.NotStarted,
      completionPercentage: 0,
    });
    this.showModal.set(true);
  }

  protected openEdit(task: ProjectTaskListItemDto): void {
    this.formWorkItemLabel = this.workItemName(task);
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.saving.set(true);
    this.api
      .getByPublicId(projectPublicId, task.publicId)
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (detail) => {
          this.modalMode.set('edit');
          this.editingTaskId.set(task.publicId);
          clearFormValidationReveal(this.showFieldErrors);
          this.taskForm.controls.workItemPublicId.clearValidators();
          this.taskForm.controls.workItemPublicId.updateValueAndValidity({ emitEvent: false });
          this.fillFormFromDetail(detail);
          this.showModal.set(true);
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected startTask(task: ProjectTaskListItemDto, event?: Event): void {
    event?.stopPropagation();
    if (!this.canStart(task)) {
      return;
    }
    this.patchTask(task.publicId, {
      status: ProjectTaskStatus.InProgress,
      startDate: task.startDate ?? this.todayIso(),
      completionPercentage: task.completionPercentage > 0 ? task.completionPercentage : 5,
    });
  }

  protected save(): void {
    if (this.taskForm.invalid) {
      revealFormValidationErrors(this.taskForm, this.showFieldErrors);
      return;
    }
    if (this.modalMode() === 'create') {
      this.saveCreate();
    } else {
      this.saveEdit();
    }
  }

  protected drop(event: CdkDragDrop<ProjectTaskListItemDto[]>, targetStatus: number): void {
    if (!this.canEdit()) {
      return;
    }
    const cols = this.columns();
    const sourceCol = cols.find((c) => c.tasks === event.previousContainer.data);
    const targetCol = cols.find((c) => c.status === targetStatus);
    if (!sourceCol || !targetCol) {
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

    const patch: TaskPatch = { status: targetStatus as never };
    if (targetStatus === ProjectTaskStatus.InProgress && !moved.startDate) {
      patch.startDate = this.todayIso();
    }
    if (targetStatus === ProjectTaskStatus.Completed) {
      patch.completionPercentage = 100;
    }

    this.patchTask(moved.publicId, patch, () => {
      this.columns.set(this.boardSnapshot);
    });
  }

  protected load(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.loading.set(true);
    forkJoin({
      project: this.projectsApi.getByPublicId(projectPublicId),
      tasks: this.api.list(projectPublicId),
      workItems: this.workItemsApi.listTree(projectPublicId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ project, tasks, workItems }) => {
          this.branchPublicId = project.branchPublicId;
          this.project.set(project);
          this.tasks.set(tasks);
          this.workItemOptions.set(this.flattenWorkItems(workItems));
          this.syncKanbanColumns();
          this.loadEmployees(project.branchPublicId);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private saveCreate(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    const raw = this.taskForm.getRawValue();
    this.saving.set(true);
    this.api
      .create(projectPublicId, {
        workItemPublicId: raw.workItemPublicId,
        nameAr: raw.nameAr.trim(),
        nameEn: raw.nameEn.trim(),
        priority: raw.priority as never,
        assignedEmployeePublicId: raw.assignedEmployeePublicId.trim() || null,
        startDate: raw.startDate || null,
        finishDate: raw.finishDate || null,
        estimatedHours: 0,
        estimatedCost: 0,
      })
      .pipe(
        finalize(() => this.saving.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showFieldErrors);
          this.showModal.set(false);
          this.load();
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  private saveEdit(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    const taskId = this.editingTaskId();
    if (!projectPublicId || !taskId) {
      return;
    }
    const raw = this.taskForm.getRawValue();
    this.saving.set(true);
    this.api
      .getByPublicId(projectPublicId, taskId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.api
            .update(projectPublicId, taskId, {
              nameAr: raw.nameAr.trim(),
              nameEn: raw.nameEn.trim(),
              description: detail.description,
              estimatedHours: detail.estimatedHours,
              actualHours: detail.actualHours,
              estimatedCost: detail.estimatedCost,
              actualCost: detail.actualCost,
              assignedEmployeePublicId: raw.assignedEmployeePublicId.trim() || null,
              priority: raw.priority as never,
              status: raw.status as never,
              completionPercentage: this.resolveCompletionPercentage(raw.status, raw.completionPercentage),
              startDate: raw.startDate || null,
              finishDate: raw.finishDate || null,
            })
            .pipe(
              finalize(() => this.saving.set(false)),
              takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
              next: () => {
                clearFormValidationReveal(this.showFieldErrors);
                this.showModal.set(false);
                this.load();
              },
              error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
            });
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
        },
      });
  }

  private fillFormFromDetail(detail: ProjectTaskDetailDto): void {
    this.taskForm.patchValue({
      workItemPublicId: detail.workItemPublicId,
      nameAr: detail.nameAr,
      nameEn: detail.nameEn,
      priority: detail.priority,
      assignedEmployeePublicId: detail.assignedEmployeePublicId ?? '',
      startDate: this.toInputDate(detail.startDate),
      finishDate: this.toInputDate(detail.finishDate),
      completionPercentage: this.resolveCompletionPercentage(detail.status, detail.completionPercentage),
      status: detail.status,
    });
  }

  private syncCompletionWithStatus(status: ProjectTaskStatusValue): void {
    if (status !== ProjectTaskStatus.Completed) {
      return;
    }
    const control = this.taskForm.controls.completionPercentage;
    if (control.value !== 100) {
      control.setValue(100, { emitEvent: false });
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  private resolveCompletionPercentage(
    status: ProjectTaskStatusValue,
    completionPercentage: number,
  ): number {
    return status === ProjectTaskStatus.Completed ? 100 : completionPercentage;
  }

  private loadEmployees(branchPublicId: string): void {
    if (!branchPublicId) {
      this.employees.set([]);
      return;
    }
    this.employeesApi
      .lookup(branchPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.employees.set(rows),
        error: () => this.employees.set([]),
      });
  }

  private patchTask(taskPublicId: string, patch: TaskPatch, onError?: () => void): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    this.saving.set(true);
    this.api
      .getByPublicId(projectPublicId, taskPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.api
            .update(projectPublicId, taskPublicId, {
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
              finishDate: patch.finishDate !== undefined ? patch.finishDate : detail.finishDate,
            })
            .pipe(
              finalize(() => this.saving.set(false)),
              takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
              next: () => this.load(),
              error: (err) => {
                onError?.();
                this.error.set(resolveProjectWorkspaceError(err, this.i18n));
              },
            });
        },
        error: (err) => {
          this.saving.set(false);
          onError?.();
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
        },
      });
  }

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private toInputDate(value: string | null): string {
    if (!value?.trim()) {
      return '';
    }
    return value.slice(0, 10);
  }

  private buildCalendarSections(tasks: ProjectTaskListItemDto[]): CalendarSection[] {
    const groups = new Map<string, ProjectTaskListItemDto[]>();
    for (const task of tasks) {
      const dateKey = task.finishDate?.trim() || task.startDate?.trim() || '';
      const key = dateKey || '__unscheduled__';
      const bucket = groups.get(key) ?? [];
      bucket.push(task);
      groups.set(key, bucket);
    }

    const sections: CalendarSection[] = [];
    const sortedKeys = [...groups.keys()].sort((a, b) => {
      if (a === '__unscheduled__') {
        return 1;
      }
      if (b === '__unscheduled__') {
        return -1;
      }
      return Date.parse(a) - Date.parse(b);
    });

    for (const key of sortedKeys) {
      const bucket = groups.get(key) ?? [];
      sections.push({
        key,
        label:
          key === '__unscheduled__'
            ? this.i18n.translate('projectWorkspace.tasksUnscheduled')
            : this.formatDate(key),
        tasks: bucket.sort((a, b) => this.taskName(a).localeCompare(this.taskName(b), this.lang())),
      });
    }
    return sections;
  }

  private syncKanbanColumns(): void {
    const ids = this.statusColumns.map((s) => this.columnId(s));
    const tasks = this.filteredTasks();
    const cols: KanbanColumn[] = this.statusColumns.map((status, index) => ({
      status,
      tasks: tasks.filter((t) => t.status === status),
      connectedTo: ids.filter((_, i) => i !== index),
    }));
    this.columns.set(cols);
  }

  private defaultWorkItemId(): string {
    return this.workItemOptions()[0]?.publicId ?? '';
  }

  private flattenWorkItems(nodes: ProjectWorkItemTreeNodeDto[], depth = 0): WorkItemOption[] {
    const out: WorkItemOption[] = [];
    for (const node of nodes) {
      const prefix = depth > 0 ? `${'—'.repeat(depth)} ` : '';
      out.push({
        publicId: node.publicId,
        label: prefix + bilingualName(this.lang(), node.nameAr, node.nameEn),
      });
      if (node.children?.length) {
        out.push(...this.flattenWorkItems(node.children, depth + 1));
      }
    }
    return out;
  }
}

interface TaskPatch {
  status?: ProjectTaskListItemDto['status'];
  startDate?: string | null;
  finishDate?: string | null;
  completionPercentage?: number;
}
