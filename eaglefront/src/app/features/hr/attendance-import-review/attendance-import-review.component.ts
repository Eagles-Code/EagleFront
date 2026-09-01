import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import {
  ATTENDANCE_PERMISSIONS,
  authHasAttendancePermission,
} from '../../../core/hr/attendance-permissions';
import { AttendanceImportsService } from '../../../core/hr/attendance-imports.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  AttendanceImportBatchDetailDto,
  AttendanceImportLineDto,
  AttendanceImportLineStatus,
} from '../../../core/models/attendance-import.model';
import {
  IMPORT_STATUS_DRAFT,
  LINE_CONFLICT,
  LINE_SKIPPED,
  LINE_UNKNOWN,
} from '../../../core/models/attendance-import.model';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import {
  attendanceStatusLabelKey,
  formatAttendanceDate,
  formatAttendanceTime,
  parseAttendanceDateTime,
} from '../attendance.util';
import { FormsModule } from '@angular/forms';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import {
  formatImportSummary,
  importSourceLabelKey,
  importStatusBadgeClass,
  importStatusLabelKey,
  lineStatusBadgeClass,
  lineStatusLabelKey,
  resolveAttendanceImportError,
} from '../attendance-import.util';

export interface DeviceCodeLinkRow {
  deviceUserId: string;
  lineCount: number;
  lineStatus: AttendanceImportLineStatus;
  employeePublicId: string | null;
  employeeLabel: string | null;
}

@Component({
  selector: 'app-attendance-import-review',
  imports: [TranslatePipe, RouterLink, FormsModule, AppDateInputComponent],
  templateUrl: './attendance-import-review.component.html',
  styleUrls: ['./attendance-import-review.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceImportReviewComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(AttendanceImportsService);
  private readonly employeesApi = inject(EmployeesService);

  protected readonly batch = signal<AttendanceImportBatchDetailDto | null>(null);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly acting = signal(false);
  protected readonly confirmPost = signal(false);

  protected readonly filterSearch = signal('');
  protected readonly filterLineStatus = signal<'all' | '1' | '2' | '3' | '4'>('all');
  protected readonly filterFromDate = signal('');
  protected readonly filterToDate = signal('');
  protected readonly filterEmployeeSearch = signal('');

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly isDraft = computed(() => this.batch()?.status === IMPORT_STATUS_DRAFT);

  protected readonly filteredLines = computed(() => {
    const lines = this.batch()?.lines ?? [];
    const q = this.filterSearch().trim().toLowerCase();
    const status = this.filterLineStatus();
    const from = this.filterFromDate().trim();
    const to = this.filterToDate().trim();

    return lines.filter((line) => {
      if (status !== 'all' && String(line.lineStatus) !== status) {
        return false;
      }
      const workDate = (line.workDate ?? '').slice(0, 10);
      if (from && workDate < from) {
        return false;
      }
      if (to && workDate > to) {
        return false;
      }
      if (!q) {
        return true;
      }
      const hay = [
        line.deviceUserId,
        line.employeeCode,
        line.employeeNameAr,
        line.employeeNameEn,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  });

  /** Unique device codes that need linking (unknown) or can be re-linked. */
  protected readonly deviceCodeLinks = computed((): DeviceCodeLinkRow[] => {
    const lines = this.batch()?.lines ?? [];
    const map = new Map<string, DeviceCodeLinkRow>();
    for (const line of lines) {
      if (line.lineStatus === LINE_SKIPPED) {
        continue;
      }
      const key = line.deviceUserId.trim();
      if (!key) {
        continue;
      }
      const existing = map.get(key);
      if (existing) {
        existing.lineCount += 1;
        continue;
      }
      map.set(key, {
        deviceUserId: key,
        lineCount: 1,
        lineStatus: line.lineStatus,
        employeePublicId: line.employeePublicId,
        employeeLabel: this.employeeLabel(line),
      });
    }
    return [...map.values()].sort((a, b) => {
      // Unknown first, then by device id.
      if (a.lineStatus === LINE_UNKNOWN && b.lineStatus !== LINE_UNKNOWN) {
        return -1;
      }
      if (b.lineStatus === LINE_UNKNOWN && a.lineStatus !== LINE_UNKNOWN) {
        return 1;
      }
      return a.deviceUserId.localeCompare(b.deviceUserId, undefined, { numeric: true });
    });
  });

  protected readonly unknownDeviceCount = computed(
    () => this.deviceCodeLinks().filter((r) => r.lineStatus === LINE_UNKNOWN).length,
  );

  protected readonly filteredEmployees = computed(() => {
    const q = this.filterEmployeeSearch().trim().toLowerCase();
    const list = this.employees();
    if (!q) {
      return list;
    }
    return list.filter((e) => {
      const hay = [e.employeeCode, e.displayNameAr, e.displayNameEn].join(' ').toLowerCase();
      return hay.includes(q);
    });
  });

  constructor() {
    effect(() => {
      if (this.confirmPost()) {
        toastPermissionWarning(this.toast, this.i18n.translate('attendanceImport.confirmPostBody'), 'attendance-import-review-perm-0');
      }
    });

    const publicId = this.route.snapshot.paramMap.get('publicId') ?? '';
    this.reload(publicId);
  }

  protected hasApprovePermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.approve);
  }

  protected hasEditPermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.edit);
  }

  protected employeeLabel(line: {
    employeeNameAr?: string | null;
    employeeNameEn?: string | null;
    employeeCode?: string | null;
    deviceUserId: string;
  }): string {
    const ar = line.employeeNameAr?.trim();
    const en = line.employeeNameEn?.trim();
    const code = line.employeeCode?.trim();
    const name =
      this.lang() === 'en' ? en || ar || '' : ar || en || '';
    if (name && code) {
      return `${code} — ${name}`;
    }
    return name || code || line.deviceUserId;
  }

  protected employeeInitials(line: {
    employeeNameAr?: string | null;
    employeeNameEn?: string | null;
    deviceUserId: string;
  }): string {
    const label = this.employeeLabel(line);
    const parts = label.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0]!.charAt(0) + parts[1]!.charAt(0)).toUpperCase();
    }
    const token = parts[0] ?? line.deviceUserId;
    return token.slice(0, 2).toUpperCase();
  }

  protected formatDate(iso: string): string {
    return formatAttendanceDate(iso, this.lang());
  }

  protected formatTime(iso: string | null): string {
    return formatAttendanceTime(iso, this.lang());
  }

  /** Actual worked hours from check-in / check-out (supports overnight). */
  protected workHoursLabel(line: AttendanceImportLineDto): string {
    if (!line.checkInAt?.trim() || !line.checkOutAt?.trim()) {
      return '—';
    }
    const start = this.toLocalDate(line.checkInAt);
    const end = this.toLocalDate(line.checkOutAt);
    if (!start || !end) {
      return '—';
    }
    let ms = end.getTime() - start.getTime();
    if (ms < 0) {
      ms += 24 * 60 * 60 * 1000;
    }
    const totalMinutes = Math.round(ms / 60_000);
    if (totalMinutes <= 0) {
      return '—';
    }
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return this.i18n.translate('attendanceImport.workHoursValue', {
      hours: h,
      minutes: String(m).padStart(2, '0'),
    });
  }

  protected summaryText(): string {
    return formatImportSummary(this.batch()?.summaryJson ?? null, this.i18n);
  }

  protected clearFilters(): void {
    this.filterSearch.set('');
    this.filterLineStatus.set('all');
    this.filterFromDate.set('');
    this.filterToDate.set('');
  }

  protected reload(publicId?: string): void {
    const id = publicId ?? this.batch()?.publicId ?? this.route.snapshot.paramMap.get('publicId') ?? '';
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.api.getByPublicId(id).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (detail) => {
        this.batch.set(detail);
        this.employeesApi.lookup(detail.branchPublicId).subscribe({
          next: (list) => this.employees.set(list),
        });
      },
      error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
    });
  }

  /** Link one line to an employee. */
  protected mapEmployee(linePublicId: string, employeePublicId: string): void {
    const b = this.batch();
    if (!b || !this.hasEditPermission() || !employeePublicId) {
      return;
    }
    this.acting.set(true);
    this.api
      .updateLine(b.publicId, linePublicId, { employeePublicId })
      .pipe(finalize(() => this.acting.set(false)))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('attendanceImport.linkSuccess'));
          this.reload();
        },
        error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
      });
  }

  /**
   * Link a fingerprint device code to an employee for all lines with that code.
   */
  protected linkDeviceCode(deviceUserId: string, employeePublicId: string): void {
    const b = this.batch();
    if (!b || !this.hasEditPermission() || !employeePublicId) {
      return;
    }
    const targets = b.lines.filter(
      (l) => l.deviceUserId.trim() === deviceUserId.trim() && l.lineStatus !== LINE_SKIPPED,
    );
    if (targets.length === 0) {
      return;
    }

    this.acting.set(true);
    forkJoin(
      targets.map((line) =>
        this.api.updateLine(b.publicId, line.publicId, { employeePublicId }),
      ),
    )
      .pipe(finalize(() => this.acting.set(false)))
      .subscribe({
        next: () => {
          this.success.set(
            this.i18n.translate('attendanceImport.linkDeviceSuccess', {
              code: deviceUserId,
              count: targets.length,
            }),
          );
          this.reload();
        },
        error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
      });
  }

  protected skipLine(linePublicId: string): void {
    const b = this.batch();
    if (!b || !this.hasEditPermission()) {
      return;
    }
    this.acting.set(true);
    this.api
      .updateLine(b.publicId, linePublicId, { skip: true })
      .pipe(finalize(() => this.acting.set(false)))
      .subscribe({
        next: () => this.reload(),
        error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
      });
  }

  protected overwriteLine(linePublicId: string): void {
    const b = this.batch();
    if (!b || !this.hasEditPermission()) {
      return;
    }
    this.acting.set(true);
    this.api
      .updateLine(b.publicId, linePublicId, { overwriteOnPost: true })
      .pipe(finalize(() => this.acting.set(false)))
      .subscribe({
        next: () => this.reload(),
        error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
      });
  }

  protected requestPost(): void {
    this.confirmPost.set(true);
  }

  protected cancelPostConfirm(): void {
    this.confirmPost.set(false);
  }

  protected postBatch(): void {
    const b = this.batch();
    if (!b || !this.hasApprovePermission()) {
      return;
    }
    this.acting.set(true);
    this.confirmPost.set(false);
    this.api
      .post(b.publicId)
      .pipe(finalize(() => this.acting.set(false)))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('attendanceImport.postSuccess'));
          this.reload();
        },
        error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
      });
  }

  protected cancelBatch(): void {
    const b = this.batch();
    if (!b || !this.hasEditPermission()) {
      return;
    }
    this.acting.set(true);
    this.api
      .cancel(b.publicId)
      .pipe(finalize(() => this.acting.set(false)))
      .subscribe({
        next: () => void this.router.navigate(['/app/hr/attendance-imports']),
        error: (err: unknown) => this.error.set(resolveAttendanceImportError(err, this.i18n)),
      });
  }

  protected statusKey(): string {
    const b = this.batch();
    return b ? importStatusLabelKey(b.status) : '';
  }

  protected statusClass(): string {
    const b = this.batch();
    return b ? importStatusBadgeClass(b.status) : '';
  }

  protected sourceKey(): string {
    const b = this.batch();
    return b ? importSourceLabelKey(b.source) : '';
  }

  protected lineStatusKey(line: { lineStatus: Parameters<typeof lineStatusLabelKey>[0] }): string {
    return lineStatusLabelKey(line.lineStatus);
  }

  protected lineStatusClass(line: { lineStatus: Parameters<typeof lineStatusBadgeClass>[0] }): string {
    return lineStatusBadgeClass(line.lineStatus);
  }

  protected proposedStatusKey(status: number): string {
    return attendanceStatusLabelKey(status as 1);
  }

  protected employeeOptionName(e: EmployeeLookupItemDto): string {
    return this.lang() === 'en'
      ? e.displayNameEn || e.displayNameAr || e.employeeCode
      : e.displayNameAr || e.displayNameEn || e.employeeCode;
  }

  protected isUnknown(line: AttendanceImportLineDto): boolean {
    return line.lineStatus === LINE_UNKNOWN;
  }

  protected isConflict(line: AttendanceImportLineDto): boolean {
    return line.lineStatus === LINE_CONFLICT;
  }

  private toLocalDate(iso: string): Date | null {
    const parts = parseAttendanceDateTime(iso);
    if (!parts) {
      return null;
    }
    return new Date(
      Number(parts.date.slice(0, 4)),
      Number(parts.date.slice(5, 7)) - 1,
      Number(parts.date.slice(8, 10)),
      Number(parts.hours),
      Number(parts.minutes),
      0,
      0,
    );
  }
}
