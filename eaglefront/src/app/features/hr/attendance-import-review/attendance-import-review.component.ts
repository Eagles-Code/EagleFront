import { createTransientMessageSignal } from '../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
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
import type { AttendanceImportBatchDetailDto } from '../../../core/models/attendance-import.model';
import { IMPORT_STATUS_DRAFT } from '../../../core/models/attendance-import.model';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import {
  attendanceStatusLabelKey,
  formatAttendanceDate,
  formatAttendanceTime,
} from '../attendance.util';
import {
  formatImportSummary,
  importSourceLabelKey,
  importStatusBadgeClass,
  importStatusLabelKey,
  lineStatusBadgeClass,
  lineStatusLabelKey,
  resolveAttendanceImportError,
} from '../attendance-import.util';

@Component({
  selector: 'app-attendance-import-review',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './attendance-import-review.component.html',
  styleUrl: './attendance-import-review.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceImportReviewComponent {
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
  protected readonly error = signal<string | null>(null);
  protected readonly success = createTransientMessageSignal();
  protected readonly confirmPost = signal(false);

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly isDraft = computed(() => this.batch()?.status === IMPORT_STATUS_DRAFT);

  constructor() {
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
    deviceUserId: string;
  }): string {
    const ar = line.employeeNameAr?.trim();
    const en = line.employeeNameEn?.trim();
    if (this.lang() === 'en') {
      return en || ar || line.deviceUserId;
    }
    return ar || en || line.deviceUserId;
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

  protected summaryText(): string {
    return formatImportSummary(this.batch()?.summaryJson ?? null, this.i18n);
  }

  protected reload(publicId?: string): void {
    const id = publicId ?? this.batch()?.publicId ?? this.route.snapshot.paramMap.get('publicId') ?? '';
    if (!id) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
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

  protected mapEmployee(linePublicId: string, employeePublicId: string): void {
    const b = this.batch();
    if (!b || !this.hasEditPermission()) {
      return;
    }
    this.acting.set(true);
    this.api
      .updateLine(b.publicId, linePublicId, { employeePublicId })
      .pipe(finalize(() => this.acting.set(false)))
      .subscribe({
        next: () => this.reload(),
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
}
