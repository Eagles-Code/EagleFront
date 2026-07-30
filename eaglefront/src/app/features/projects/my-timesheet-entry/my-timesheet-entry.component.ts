import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ToastService } from '../../../core/ui/toast.service';
import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { forkJoin, switchMap } from 'rxjs';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  MyProjectTaskListItemDto,
  MyProjectTimesheetEntryDto,
} from '../../../core/models/project.model';
import { ProjectTimesheetApprovalStatus } from '../../../core/models/project.model';
import { MyTimesheetsService } from '../../../core/projects/my-timesheets.service';
import { ProjectTasksService } from '../../../core/projects/project-tasks.service';
import { TimesheetEntrySaveService } from '../../../core/projects/timesheet-entry-save.service';
import {
  formatHoursAsHhMm,
  roundHoursToNearestMinute,
} from '../../../core/projects/timesheet-hours.util';
import { TimesheetTimerService } from '../../../core/projects/timesheet-timer.service';
import { ProjectTimesheetsService } from '../../../core/projects/project-timesheets.service';
import {
  PROJECT_TIMESHEET_PERMISSIONS,
  authHasProjectPermission,
} from '../../../core/projects/project-permissions';
import { AuthService } from '../../../core/auth/auth.service';
import {
  projectTimesheetApprovalStatusLabel,
  resolveMyTimesheetError,
} from '../project.util';
import { bilingualName } from '../project-workspace/project-workspace-tab.util';

interface TimesheetGridRow {
  taskPublicId: string;
  projectPublicId: string;
  projectCode: string;
  projectNameAr: string;
  projectNameEn: string;
  taskNameAr: string;
  taskNameEn: string;
  workItemNameAr: string;
  workItemNameEn: string;
}

@Component({
  selector: 'app-my-timesheet-entry',
  imports: [TranslatePipe, DecimalPipe, FormsModule],
  templateUrl: './my-timesheet-entry.component.html',
  styleUrl: './my-timesheet-entry.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyTimesheetEntryComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  private readonly myTimesheetsApi = inject(MyTimesheetsService);
  private readonly tasksApi = inject(ProjectTasksService);
  private readonly timesheetsApi = inject(ProjectTimesheetsService);
  private readonly saveApi = inject(TimesheetEntrySaveService);
  protected readonly timer = inject(TimesheetTimerService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly tasks = signal<MyProjectTaskListItemDto[]>([]);
  protected readonly entries = signal<MyProjectTimesheetEntryDto[]>([]);
  protected readonly employeePublicId = signal<string | null>(null);
  protected readonly weekStart = signal(this.startOfWorkWeek(new Date()));
  protected readonly timerTaskPublicId = signal('');

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly workDays = computed(() => {
    const start = this.weekStart();
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      return this.formatLocalDate(d);
    });
  });

  protected readonly gridRows = computed(() => this.buildGridRows());
  protected readonly weekTotalHours = computed(() =>
    this.entries().reduce((sum, e) => sum + e.hours, 0),
  );
  protected readonly activeProjectsCount = computed(() => {
    const ids = new Set(this.gridRows().map((r) => r.projectPublicId));
    return ids.size;
  });
  protected readonly weekStatusLabel = computed(() => {
    const items = this.entries();
    if (items.length === 0) {
      return projectTimesheetApprovalStatusLabel(ProjectTimesheetApprovalStatus.Draft, this.i18n);
    }
    if (items.some((e) => e.approvalStatus === ProjectTimesheetApprovalStatus.Rejected)) {
      return projectTimesheetApprovalStatusLabel(ProjectTimesheetApprovalStatus.Rejected, this.i18n);
    }
    if (items.some((e) => e.approvalStatus === ProjectTimesheetApprovalStatus.PendingApproval)) {
      return projectTimesheetApprovalStatusLabel(
        ProjectTimesheetApprovalStatus.PendingApproval,
        this.i18n,
      );
    }
    if (items.every((e) => e.approvalStatus === ProjectTimesheetApprovalStatus.Approved)) {
      return projectTimesheetApprovalStatusLabel(ProjectTimesheetApprovalStatus.Approved, this.i18n);
    }
    return projectTimesheetApprovalStatusLabel(ProjectTimesheetApprovalStatus.Draft, this.i18n);
  });

  protected readonly timerTaskOptions = computed(() =>
    this.gridRows().map((row) => ({
      taskPublicId: row.taskPublicId,
      projectPublicId: row.projectPublicId,
      label: `${this.projectName(row)} — ${this.taskName(row)}`,
    })),
  );

  protected readonly today = this.formatLocalDate(new Date());
  protected readonly TimesheetStatus = ProjectTimesheetApprovalStatus;

  constructor() {
    this.load();
  }

  protected canEdit(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_TIMESHEET_PERMISSIONS.edit);
  }

  protected canCreate(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_TIMESHEET_PERMISSIONS.create);
  }

  protected weekRangeLabel(): string {
    const days = this.workDays();
    if (days.length === 0) {
      return '';
    }
    const start = new Date(`${days[0]}T00:00:00`);
    const end = new Date(`${days[days.length - 1]}T00:00:00`);
    const fmt: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
    return `${start.toLocaleDateString(this.lang(), fmt)} – ${end.toLocaleDateString(this.lang(), fmt)}`;
  }

  protected dayLabel(date: string): string {
    const d = new Date(`${date}T00:00:00`);
    return d.toLocaleDateString(this.lang(), { weekday: 'short' });
  }

  protected daySubLabel(date: string): string {
    const d = new Date(`${date}T00:00:00`);
    return d.toLocaleDateString(this.lang(), { day: 'numeric', month: 'short' });
  }

  protected projectName(row: TimesheetGridRow): string {
    return bilingualName(this.lang(), row.projectNameAr, row.projectNameEn) || row.projectCode;
  }

  protected taskName(row: TimesheetGridRow): string {
    return bilingualName(this.lang(), row.taskNameAr, row.taskNameEn);
  }

  protected rowSubtitle(row: TimesheetGridRow): string {
    return bilingualName(this.lang(), row.workItemNameAr, row.workItemNameEn);
  }

  protected cellHours(taskPublicId: string, date: string): number {
    return this.entriesForCell(taskPublicId, date).reduce((sum, e) => sum + e.hours, 0);
  }

  protected rowTotal(taskPublicId: string): number {
    return this.workDays().reduce((sum, day) => sum + this.cellHours(taskPublicId, day), 0);
  }

  protected dayTotal(date: string): number {
    return this.gridRows().reduce((sum, row) => sum + this.cellHours(row.taskPublicId, date), 0);
  }

  protected cellEditable(taskPublicId: string, date: string): boolean {
    if (!this.canEdit() && !this.canCreate()) {
      return false;
    }
    const items = this.entriesForCell(taskPublicId, date);
    if (items.length === 0) {
      return this.canCreate();
    }
    return items.some(
      (e) =>
        e.approvalStatus === ProjectTimesheetApprovalStatus.Draft ||
        e.approvalStatus === ProjectTimesheetApprovalStatus.Rejected,
    );
  }

  protected isToday(date: string): boolean {
    return date === this.today;
  }

  protected prevWeek(): void {
    const d = new Date(this.weekStart());
    d.setDate(d.getDate() - 7);
    this.weekStart.set(this.startOfWorkWeek(d));
    this.load();
  }

  protected nextWeek(): void {
    const d = new Date(this.weekStart());
    d.setDate(d.getDate() + 7);
    this.weekStart.set(this.startOfWorkWeek(d));
    this.load();
  }

  protected startTimer(): void {
    const taskPublicId = this.timerTaskPublicId().trim();
    const row = this.gridRows().find((r) => r.taskPublicId === taskPublicId);
    const employeePublicId = this.employeePublicId();
    if (!row || !employeePublicId) {
      this.error.set(this.i18n.translate('myTimesheet.errorSelectTask'));
      return;
    }
    if (this.timer.isRunning()) {
      return;
    }
    this.timer.start({
      taskPublicId: row.taskPublicId,
      projectPublicId: row.projectPublicId,
      employeePublicId,
      taskLabel: `${this.projectName(row)} — ${this.taskName(row)}`,
    });
  }

  protected stopTimer(): void {
    this.timer.stop();
  }

  protected cancelTimer(): void {
    this.timer.cancel();
  }

  protected discardTimerReview(): void {
    this.timer.clearReview();
  }

  protected confirmTimerReview(): void {
    const review = this.timer.pendingReview();
    if (!review) {
      return;
    }
    const hours = this.timer.reviewHours();
    if (hours <= 0) {
      this.error.set(this.i18n.translate('myTimesheet.errorInvalidTimeRange'));
      return;
    }
    const employeePublicId = this.employeePublicId() ?? review.employeePublicId;
    if (!employeePublicId) {
      return;
    }

    this.saving.set(true);
    this.error.set(null);

    if (review.savedEntryPublicId && review.lastSavedHours != null) {
      const entry = this.entries().find((e) => e.publicId === review.savedEntryPublicId);
      const currentHours = entry?.hours ?? review.lastSavedHours;
      const nextHours = roundHoursToNearestMinute(
        Math.min(24, currentHours - review.lastSavedHours + hours),
      );
      if (nextHours <= 0) {
        this.saving.set(false);
        this.error.set(this.i18n.translate('myTimesheet.errorInvalidTimeRange'));
        return;
      }

      this.timesheetsApi
        .update(review.projectPublicId, review.savedEntryPublicId, {
          taskPublicId: review.taskPublicId,
          workDate: review.workDate,
          hours: nextHours,
          overtimeHours: 0,
          costRate: 0,
          billingRate: 0,
          isBillable: true,
        })
        .pipe(
          switchMap(() =>
            this.timesheetsApi.submit(review.projectPublicId, review.savedEntryPublicId!),
          ),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe({
          next: () => {
            this.saving.set(false);
            this.timer.markReviewSaved(review.savedEntryPublicId!, hours);
            this.success.set(this.i18n.translate('myTimesheet.timerSavedCanEdit'));
            this.load();
          },
          error: (err) => {
            this.saving.set(false);
            this.error.set(resolveMyTimesheetError(err, this.i18n));
          },
        });
      return;
    }

    this.saveApi
      .saveHours({
        projectPublicId: review.projectPublicId,
        taskPublicId: review.taskPublicId,
        employeePublicId,
        workDate: review.workDate,
        hours,
        additive: true,
        autoSubmit: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (publicId) => {
          this.saving.set(false);
          this.timer.markReviewSaved(publicId, hours);
          this.success.set(this.i18n.translate('myTimesheet.timerSavedCanEdit'));
          this.load();
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(resolveMyTimesheetError(err, this.i18n));
        },
      });
  }

  protected timerReviewSaveLabel(): string {
    return this.i18n.translate(
      this.timer.isReviewSaved() ? 'myTimesheet.timerUpdate' : 'myTimesheet.timerConfirmSave',
    );
  }

  protected timerReviewDiscardLabel(): string {
    return this.i18n.translate(
      this.timer.isReviewSaved() ? 'myTimesheet.timerDone' : 'myTimesheet.timerDiscard',
    );
  }

  protected timerReviewHoursLabel(): string {
    return formatHoursAsHhMm(this.timer.reviewHours(), this.lang());
  }

  protected onCellChange(taskPublicId: string, date: string, rawValue: string): void {
    const employeePublicId = this.employeePublicId();
    const row = this.gridRows().find((r) => r.taskPublicId === taskPublicId);
    if (!row || !employeePublicId) {
      return;
    }
    const parsed = Number.parseFloat(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return;
    }
    if (parsed === 0) {
      return;
    }
    const hours = roundHoursToNearestMinute(Math.min(24, parsed));
    this.persistHours(
      row.projectPublicId,
      taskPublicId,
      date,
      hours,
      employeePublicId,
      false,
      'myTimesheet.submittedForApproval',
    );
  }

  protected submitWeek(): void {
    const drafts = this.entries().filter(
      (e) => e.approvalStatus === ProjectTimesheetApprovalStatus.Draft,
    );
    if (drafts.length === 0) {
      return;
    }
    this.saving.set(true);
    let pending = drafts.length;
    for (const entry of drafts) {
      this.timesheetsApi
        .submit(entry.projectPublicId, entry.publicId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            pending -= 1;
            if (pending === 0) {
              this.saving.set(false);
              this.load();
            }
          },
          error: (err) => {
            this.saving.set(false);
            this.error.set(resolveMyTimesheetError(err, this.i18n));
          },
        });
    }
  }

  protected load(): void {
    this.loading.set(true);
    const weekStart = this.formatLocalDate(this.weekStart());
    forkJoin({
      tasks: this.tasksApi.listMyTasks(),
      week: this.myTimesheetsApi.listWeek({ weekStart }),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ tasks, week }) => {
          this.tasks.set(tasks);
          this.entries.set(week.entries);
          this.employeePublicId.set(week.employeePublicId);
          if (week.weekStart) {
            this.weekStart.set(new Date(`${this.normalizeDate(week.weekStart)}T00:00:00`));
          }
          if (!this.timerTaskPublicId() && tasks[0]?.publicId) {
            this.timerTaskPublicId.set(tasks[0].publicId);
          }
          const active = this.timer.active();
          if (active) {
            this.timerTaskPublicId.set(active.taskPublicId);
          }
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(resolveMyTimesheetError(err, this.i18n));
          this.loading.set(false);
        },
      });
  }

  private persistHours(
    projectPublicId: string,
    taskPublicId: string,
    date: string,
    hours: number,
    employeePublicId: string,
    additive: boolean,
    successKey: string,
  ): void {
    if (hours <= 0) {
      return;
    }
    if (!additive && !this.cellEditable(taskPublicId, date)) {
      this.error.set(this.i18n.translate('myTimesheet.errorLockedCell'));
      return;
    }

    this.saving.set(true);
    this.saveApi
      .saveHours({
        projectPublicId,
        taskPublicId,
        employeePublicId,
        workDate: date,
        hours,
        additive,
        autoSubmit: true,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.success.set(this.i18n.translate(successKey));
          this.load();
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(resolveMyTimesheetError(err, this.i18n));
        },
      });
  }

  private entriesForCell(taskPublicId: string, date: string): MyProjectTimesheetEntryDto[] {
    const normalized = this.normalizeDate(date);
    return this.entries().filter(
      (e) => e.taskPublicId === taskPublicId && this.normalizeDate(e.workDate) === normalized,
    );
  }

  private buildGridRows(): TimesheetGridRow[] {
    const map = new Map<string, TimesheetGridRow>();
    for (const task of this.tasks()) {
      map.set(task.publicId, {
        taskPublicId: task.publicId,
        projectPublicId: task.projectPublicId,
        projectCode: task.projectCode,
        projectNameAr: task.projectNameAr,
        projectNameEn: task.projectNameEn,
        taskNameAr: task.nameAr,
        taskNameEn: task.nameEn,
        workItemNameAr: task.workItemNameAr,
        workItemNameEn: task.workItemNameEn,
      });
    }
    for (const entry of this.entries()) {
      if (!map.has(entry.taskPublicId)) {
        map.set(entry.taskPublicId, {
          taskPublicId: entry.taskPublicId,
          projectPublicId: entry.projectPublicId,
          projectCode: entry.projectCode,
          projectNameAr: entry.projectNameAr,
          projectNameEn: entry.projectNameEn,
          taskNameAr: entry.taskNameAr,
          taskNameEn: entry.taskNameEn,
          workItemNameAr: '',
          workItemNameEn: '',
        });
      }
    }
    return [...map.values()].sort((a, b) => {
      const projectCmp = this.projectName(a).localeCompare(this.projectName(b), this.lang());
      if (projectCmp !== 0) {
        return projectCmp;
      }
      return this.taskName(a).localeCompare(this.taskName(b), this.lang());
    });
  }

  private formatLocalDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private normalizeDate(value: string): string {
    return value?.trim().slice(0, 10) ?? '';
  }

  private startOfWorkWeek(date: Date): Date {
    const d = new Date(date);
    d.setDate(d.getDate() - d.getDay());
    d.setHours(0, 0, 0, 0);
    return d;
  }
}
