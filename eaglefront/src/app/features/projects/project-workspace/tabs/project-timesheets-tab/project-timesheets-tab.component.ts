import { ToastService } from '../../../../../core/ui/toast.service';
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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppDateInputComponent } from '../../../../../core/forms';
import { ActivatedRoute } from '@angular/router';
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
  ProjectResourceAllocationListItemDto,
  ProjectTaskListItemDto,
  ProjectTimesheetListItemDto,
} from '../../../../../core/models/project.model';
import { ProjectResourceType, ProjectTimesheetApprovalStatus, ProjectTaskStatus } from '../../../../../core/models/project.model';
import { ProjectResourceAllocationsService } from '../../../../../core/projects/project-resource-allocations.service';
import { ProjectTasksService } from '../../../../../core/projects/project-tasks.service';
import { ProjectTimesheetsService } from '../../../../../core/projects/project-timesheets.service';
import { ProjectsService } from '../../../../../core/projects/projects.service';
import { PROJECT_TIMESHEET_PERMISSIONS, authHasProjectPermission } from '../../../../../core/projects/project-permissions';
import { projectTimesheetApprovalStatusLabel, resolveProjectWorkspaceError } from '../../../project.util';
import { bilingualName, workspaceProjectPublicId } from '../../project-workspace-tab.util';
import {
  PROJECT_WORKSPACE_FIELD_ERRORS,
  hoursRangeValidator,
  requiredNonEmptyGuidValidator,
} from '../../project-workspace-form.util';

interface TimesheetStaffOption {
  employeePublicId: string;
  label: string;
  isAssignee: boolean;
}

@Component({
  selector: 'app-project-timesheets-tab',
  imports: [TranslatePipe, DecimalPipe, ReactiveFormsModule, FormFieldFooterComponent,
    AppDateInputComponent,
  ],
  templateUrl: './project-timesheets-tab.component.html',
  styleUrl: './project-timesheets-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectTimesheetsTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProjectTimesheetsService);
  private readonly allocationsApi = inject(ProjectResourceAllocationsService);
  private readonly tasksApi = inject(ProjectTasksService);
  private readonly projectsApi = inject(ProjectsService);
  private readonly employeesApi = inject(EmployeesService);

  protected readonly fieldErrors = PROJECT_WORKSPACE_FIELD_ERRORS;
  protected readonly loading = signal(true);
  protected readonly rows = signal<ProjectTimesheetListItemDto[]>([]);
  protected readonly staff = signal<ProjectResourceAllocationListItemDto[]>([]);
  protected readonly tasks = signal<ProjectTaskListItemDto[]>([]);
  protected readonly branchEmployees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly projectLabel = signal('');
  protected readonly viewMode = signal<'week' | 'month'>('week');
  protected readonly weekStart = signal(this.startOfWeek(new Date()));
  protected readonly showModal = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly modalTaskPublicId = signal('');

  protected readonly createForm = this.fb.nonNullable.group({
    taskPublicId: ['', requiredNonEmptyGuidValidator()],
    employeePublicId: ['', requiredNonEmptyGuidValidator()],
    workDate: [this.formatLocalDate(new Date()), Validators.required],
    hours: [8, hoursRangeValidator()],
  });

  protected readonly gridHours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  protected readonly slotHeightRem = 2.25;
  protected readonly entryColors = ['#1a365d', '#3182ce', '#2b6cb0', '#4299e1', '#63b3ed'];

  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly weekDays = computed(() => {
    const start = this.weekStart();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      return this.formatLocalDate(d);
    });
  });

  protected readonly weekTotalHours = computed(() =>
    this.rowsForView().reduce((sum, r) => sum + r.hours, 0),
  );

  protected readonly avgHours = computed(() => {
    const items = this.rowsForView();
    if (items.length === 0) {
      return 0;
    }
    return this.weekTotalHours() / items.length;
  });

  protected readonly pendingApprovalsCount = computed(() =>
    this.rowsForView().filter((r) => r.approvalStatus === ProjectTimesheetApprovalStatus.PendingApproval).length,
  );

  protected readonly draftCount = computed(() =>
    this.rowsForView().filter((r) => r.approvalStatus === ProjectTimesheetApprovalStatus.Draft).length,
  );

  protected readonly completedTasksCount = computed(() =>
    this.tasks().filter((t) => t.status === ProjectTaskStatus.Completed).length,
  );

  private readonly taskById = computed(() => {
    const map = new Map<string, ProjectTaskListItemDto>();
    for (const t of this.tasks()) {
      map.set(t.publicId, t);
    }
    return map;
  });

  protected readonly staffOptions = computed(() => this.buildStaffOptions(this.modalTaskPublicId()));

  private readonly employeeLabelById = computed(() => {
    const map = new Map<string, string>();
    for (const task of this.tasks()) {
      if (task.assignedEmployeePublicId) {
        const name = bilingualName(this.lang(), task.assignedEmployeeNameAr, task.assignedEmployeeNameEn);
        map.set(task.assignedEmployeePublicId, name || task.assignedEmployeePublicId);
      }
    }
    for (const allocation of this.staff()) {
      if (allocation.employeePublicId && allocation.resourceName?.trim()) {
        map.set(allocation.employeePublicId, allocation.resourceName.trim());
      }
    }
    for (const employee of this.branchEmployees()) {
      const name = bilingualName(this.lang(), employee.displayNameAr, employee.displayNameEn);
      map.set(employee.publicId, name || employee.employeeCode);
    }
    return map;
  });

  constructor() {
    this.createForm.controls.taskPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((taskPublicId) => this.onModalTaskChange(taskPublicId));
    this.load();
  }

  protected statusLabel(s: number): string {
    return projectTimesheetApprovalStatusLabel(s as never, this.i18n);
  }

  protected taskLabel(task: ProjectTaskListItemDto): string {
    return bilingualName(this.lang(), task.nameAr, task.nameEn);
  }

  protected staffOptionLabel(option: TimesheetStaffOption): string {
    if (option.isAssignee) {
      return `${option.label} (${this.i18n.translate('projectWorkspace.timesheetAssignee')})`;
    }
    return option.label;
  }

  protected entryTaskLabel(entry: ProjectTimesheetListItemDto): string {
    const task = this.taskById().get(entry.taskPublicId);
    return task ? this.taskLabel(task) : entry.taskPublicId;
  }

  protected entryStaffLabel(entry: ProjectTimesheetListItemDto): string {
    return this.employeeLabelById().get(entry.employeePublicId) ?? entry.employeePublicId;
  }

  protected allocationStaffLabel(allocation: ProjectResourceAllocationListItemDto): string {
    if (allocation.employeePublicId) {
      return this.employeeLabelById().get(allocation.employeePublicId) ?? allocation.resourceName?.trim() ?? allocation.employeePublicId;
    }
    return allocation.resourceName?.trim() || allocation.publicId;
  }

  protected statusBadgeClass(s: number): string {
    switch (s) {
      case ProjectTimesheetApprovalStatus.Approved:
        return 'pws-badge--success';
      case ProjectTimesheetApprovalStatus.PendingApproval:
        return 'pws-badge--warning';
      case ProjectTimesheetApprovalStatus.Rejected:
        return 'pws-badge--danger';
      default:
        return 'pws-badge--muted';
    }
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_TIMESHEET_PERMISSIONS.edit);
  }

  protected canApprove(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_TIMESHEET_PERMISSIONS.approve);
  }

  protected rowsForView(): ProjectTimesheetListItemDto[] {
    const items = this.rows();
    if (this.viewMode() === 'month') {
      const month = this.formatLocalDate(this.weekStart()).slice(0, 7);
      return items.filter((r) => this.normalizeWorkDate(r.workDate).startsWith(month));
    }
    const days = new Set(this.weekDays());
    return items.filter((r) => days.has(this.normalizeWorkDate(r.workDate)));
  }

  protected hoursForDay(date: string): number {
    return this.rowsForView()
      .filter((r) => this.normalizeWorkDate(r.workDate) === date)
      .reduce((sum, r) => sum + r.hours, 0);
  }

  protected entriesForDay(date: string): ProjectTimesheetListItemDto[] {
    return this.rowsForView().filter((r) => this.normalizeWorkDate(r.workDate) === date);
  }

  protected dayLabel(date: string): string {
    const d = new Date(date + 'T00:00:00');
    return d.toLocaleDateString(this.lang(), { weekday: 'short', day: 'numeric' });
  }

  protected entryColor(index: number): string {
    return this.entryColors[index % this.entryColors.length];
  }

  protected entryBlockStyle(
    entry: ProjectTimesheetListItemDto,
    dayEntries: ProjectTimesheetListItemDto[],
    entryIndex: number,
  ): { top: string; height: string; backgroundColor: string } {
    let offsetHours = 0;
    for (let i = 0; i < entryIndex; i++) {
      offsetHours += dayEntries[i]?.hours ?? 0;
    }
    const spanHours = Math.min(entry.hours, Math.max(0, this.gridHours.length - offsetHours));
    const slot = this.slotHeightRem;
    return {
      top: `${offsetHours * slot}rem`,
      height: `${spanHours * slot}rem`,
      backgroundColor: this.entryColor(entryIndex),
    };
  }

  protected prevWeek(): void {
    const d = new Date(this.weekStart());
    d.setDate(d.getDate() - 7);
    this.weekStart.set(this.startOfWeek(d));
  }

  protected nextWeek(): void {
    const d = new Date(this.weekStart());
    d.setDate(d.getDate() + 7);
    this.weekStart.set(this.startOfWeek(d));
  }

  protected openCreate(): void {
    clearFormValidationReveal(this.showFieldErrors);
    const defaultTaskId = this.tasks()[0]?.publicId ?? '';
    this.modalTaskPublicId.set(defaultTaskId);
    const options = this.buildStaffOptions(defaultTaskId);
    this.createForm.reset({
      taskPublicId: defaultTaskId,
      employeePublicId: options[0]?.employeePublicId ?? '',
      workDate: this.formatLocalDate(new Date()),
      hours: 8,
    });
    this.showModal.set(true);
  }

  protected submitAllDrafts(): void {
    const drafts = this.rowsForView().filter((r) => r.approvalStatus === ProjectTimesheetApprovalStatus.Draft);
    for (const entry of drafts) {
      this.submit(entry.publicId);
    }
  }

  protected save(): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    if (this.createForm.invalid) {
      revealFormValidationErrors(this.createForm, this.showFieldErrors);
      return;
    }
    const raw = this.createForm.getRawValue();
    this.api
      .create(projectPublicId, {
        taskPublicId: raw.taskPublicId,
        employeePublicId: raw.employeePublicId,
        workDate: raw.workDate,
        hours: raw.hours,
        overtimeHours: 0,
        costRate: 0,
        billingRate: 0,
        isBillable: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          clearFormValidationReveal(this.showFieldErrors);
          this.showModal.set(false);
          this.ensureWeekContains(raw.workDate);
          this.load();
        },
        error: (err) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected submit(id: string): void {
    this.workflow((pid) => this.api.submit(pid, id));
  }

  protected approve(id: string): void {
    this.workflow((pid) => this.api.approve(pid, id));
  }

  protected reject(id: string): void {
    this.workflow((pid) => this.api.reject(pid, id));
  }

  private onModalTaskChange(taskPublicId: string): void {
    this.modalTaskPublicId.set(taskPublicId);
    const options = this.buildStaffOptions(taskPublicId);
    const current = this.createForm.controls.employeePublicId.value;
    if (!options.some((o) => o.employeePublicId === current)) {
      this.createForm.controls.employeePublicId.setValue(options[0]?.employeePublicId ?? '');
    }
  }

  private buildStaffOptions(taskPublicId: string): TimesheetStaffOption[] {
    const task = this.taskById().get(taskPublicId);
    const options = new Map<string, TimesheetStaffOption>();

    for (const allocation of this.staff()) {
      if (!allocation.employeePublicId) {
        continue;
      }
      if (allocation.resourceType !== ProjectResourceType.Employee) {
        continue;
      }
      options.set(allocation.employeePublicId, {
        employeePublicId: allocation.employeePublicId,
        label: allocation.resourceName?.trim() || allocation.employeePublicId,
        isAssignee: false,
      });
    }

    if (task?.assignedEmployeePublicId) {
      const name = bilingualName(this.lang(), task.assignedEmployeeNameAr, task.assignedEmployeeNameEn);
      options.set(task.assignedEmployeePublicId, {
        employeePublicId: task.assignedEmployeePublicId,
        label: name || task.assignedEmployeePublicId,
        isAssignee: true,
      });
    }

    if (options.size === 0) {
      for (const employee of this.branchEmployees()) {
        const name = bilingualName(this.lang(), employee.displayNameAr, employee.displayNameEn);
        options.set(employee.publicId, {
          employeePublicId: employee.publicId,
          label: name || employee.employeeCode,
          isAssignee: false,
        });
      }
    }

    return [...options.values()].sort((a, b) => {
      if (a.isAssignee !== b.isAssignee) {
        return a.isAssignee ? -1 : 1;
      }
      return a.label.localeCompare(b.label, this.lang());
    });
  }

  private workflow(fn: (pid: string) => ReturnType<ProjectTimesheetsService['submit']>): void {
    const projectPublicId = workspaceProjectPublicId(this.route);
    if (!projectPublicId) {
      return;
    }
    fn(projectPublicId)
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
      timesheets: this.api.list(projectPublicId),
      staff: this.allocationsApi.list(projectPublicId),
      tasks: this.tasksApi.list(projectPublicId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ project, timesheets, staff, tasks }) => {
          const name = bilingualName(this.lang(), project.nameAr, project.nameEn);
          this.projectLabel.set(project.code ? `${project.code} — ${name}` : name);
          this.rows.set(timesheets);
          this.staff.set(staff);
          this.tasks.set(tasks);
          this.loadBranchEmployees(project.branchPublicId);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(resolveProjectWorkspaceError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private loadBranchEmployees(branchPublicId: string): void {
    if (!branchPublicId) {
      this.branchEmployees.set([]);
      return;
    }
    this.employeesApi
      .lookup(branchPublicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.branchEmployees.set(rows),
        error: () => this.branchEmployees.set([]),
      });
  }

  private formatLocalDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private normalizeWorkDate(value: string): string {
    return value?.trim().slice(0, 10) ?? '';
  }

  private ensureWeekContains(isoDate: string): void {
    const normalized = this.normalizeWorkDate(isoDate);
    if (!normalized) {
      return;
    }
    const entryDate = new Date(`${normalized}T00:00:00`);
    const weekStart = this.weekStart();
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);
    if (entryDate < weekStart || entryDate > weekEnd) {
      this.weekStart.set(this.startOfWeek(entryDate));
    }
  }

  private startOfWeek(date: Date): Date {
    const d = new Date(date);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  protected readonly TimesheetStatus = ProjectTimesheetApprovalStatus;
}

