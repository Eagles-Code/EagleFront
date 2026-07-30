import { CommonModule, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, forkJoin } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import type {
  ProjectTimesheetApprovalQueueItemDto,
  ProjectTimesheetApprovalSummaryDto,
} from '../../../core/models/project.model';
import { ProjectTimesheetsService } from '../../../core/projects/project-timesheets.service';
import { PROJECT_TIMESHEET_PERMISSIONS, authHasProjectPermission } from '../../../core/projects/project-permissions';
import { resolveProjectWorkspaceError } from '../project.util';

interface TimesheetApprovalGroup {
  key: string;
  employeeName: string;
  jobTitle: string | null;
  weekStart: string;
  weekEnd: string;
  totalHours: number;
  entries: ProjectTimesheetApprovalQueueItemDto[];
}

@Component({
  selector: 'app-timesheet-approval',
  imports: [CommonModule, TranslatePipe, DecimalPipe],
  templateUrl: './timesheet-approval.component.html',
  styleUrl: './timesheet-approval.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimesheetApprovalComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ProjectTimesheetsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly processing = signal(false);
  protected readonly rows = signal<ProjectTimesheetApprovalQueueItemDto[]>([]);
  protected readonly summary = signal<ProjectTimesheetApprovalSummaryDto>({
    pendingHours: 0,
    pendingEmployees: 0,
    averageHoursPerRecord: 0,
  });
  protected readonly selectedKeys = signal<Set<string>>(new Set());
  protected readonly detailGroup = signal<TimesheetApprovalGroup | null>(null);
  protected readonly lang = computed(() => this.i18n.lang());

  protected readonly groups = computed(() => this.groupRows(this.rows()));
  protected readonly selectedGroups = computed(() =>
    this.groups().filter((group) => this.selectedKeys().has(group.key)),
  );
  protected readonly allSelected = computed(
    () => this.groups().length > 0 && this.selectedKeys().size === this.groups().length,
  );
  protected readonly selectedEntryIds = computed(() =>
    this.selectedGroups().flatMap((group) => group.entries.map((entry) => entry.publicId)),
  );

  constructor() {
    this.load();
  }

  protected canApprove(): boolean {
    return authHasProjectPermission(this.auth, PROJECT_TIMESHEET_PERMISSIONS.approve);
  }

  protected toggleAll(): void {
    this.selectedKeys.set(this.allSelected() ? new Set() : new Set(this.groups().map((group) => group.key)));
  }

  protected toggleGroup(key: string): void {
    const selected = new Set(this.selectedKeys());
    selected.has(key) ? selected.delete(key) : selected.add(key);
    this.selectedKeys.set(selected);
  }

  protected isSelected(key: string): boolean {
    return this.selectedKeys().has(key);
  }

  protected openDetails(group: TimesheetApprovalGroup): void {
    this.detailGroup.set(group);
  }

  protected closeDetails(): void {
    this.detailGroup.set(null);
  }

  protected processSelected(approve: boolean): void {
    const ids = this.selectedEntryIds();
    if (!this.canApprove() || ids.length === 0 || this.processing()) {
      return;
    }
    this.processing.set(true);
    this.api
      .bulkProcess(ids, approve)
      .pipe(finalize(() => this.processing.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.selectedKeys.set(new Set());
          this.closeDetails();
          this.load();
        },
        error: (err: unknown) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  protected processGroup(group: TimesheetApprovalGroup, approve: boolean): void {
    this.selectedKeys.set(new Set([group.key]));
    this.processSelected(approve);
  }

  protected employeeInitials(group: TimesheetApprovalGroup): string {
    return group.employeeName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('');
  }

  protected entryTaskLabel(entry: ProjectTimesheetApprovalQueueItemDto): string {
    return this.lang() === 'en' ? entry.taskNameEn : entry.taskNameAr;
  }

  protected entryProjectLabel(entry: ProjectTimesheetApprovalQueueItemDto): string {
    const name = this.lang() === 'en' ? entry.projectNameEn : entry.projectNameAr;
    return entry.projectCode ? `${entry.projectCode} — ${name}` : name;
  }

  private load(): void {
    if (!this.canApprove()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    forkJoin({ rows: this.api.approvalQueue(), summary: this.api.approvalSummary() })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ rows, summary }) => {
          this.rows.set(rows);
          this.summary.set(summary);
        },
        error: (err: unknown) => this.error.set(resolveProjectWorkspaceError(err, this.i18n)),
      });
  }

  private groupRows(rows: ProjectTimesheetApprovalQueueItemDto[]): TimesheetApprovalGroup[] {
    const groups = new Map<string, TimesheetApprovalGroup>();
    for (const entry of rows) {
      const weekStart = this.weekStart(entry.workDate);
      const key = `${entry.employeePublicId}:${weekStart}`;
      const existing = groups.get(key);
      if (existing) {
        existing.entries.push(entry);
        existing.totalHours += entry.hours + entry.overtimeHours;
        continue;
      }
      const employeeName = this.lang() === 'en' ? entry.employeeNameEn : entry.employeeNameAr;
      const jobTitle = this.lang() === 'en' ? entry.jobTitleEn : entry.jobTitleAr;
      groups.set(key, {
        key,
        employeeName,
        jobTitle,
        weekStart,
        weekEnd: this.addDays(weekStart, 4),
        totalHours: entry.hours + entry.overtimeHours,
        entries: [entry],
      });
    }
    return [...groups.values()].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  }

  private weekStart(value: string): string {
    const date = new Date(`${value.slice(0, 10)}T00:00:00`);
    const day = date.getDay();
    date.setDate(date.getDate() + (day === 0 ? -6 : 1 - day));
    return this.formatDate(date);
  }

  private addDays(value: string, days: number): string {
    const date = new Date(`${value}T00:00:00`);
    date.setDate(date.getDate() + days);
    return this.formatDate(date);
  }

  private formatDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
