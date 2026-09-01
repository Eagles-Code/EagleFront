import { I18nService } from '../../../core/i18n/i18n.service';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, filter, finalize, map, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import {
  ATTENDANCE_PERMISSIONS,
  authHasAttendancePermission,
} from '../../../core/hr/attendance-permissions';
import { mapListRowsToDocument } from '../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import {
  countSyntheticLeaveRows,
  isSyntheticLeaveAttendanceRecord,
  mergeApprovedLeaveIntoAttendanceRecords,
} from '../../../core/hr/attendance-leave-merge.util';
import { AttendanceRecordsService } from '../../../core/hr/attendance-records.service';
import { LeaveRequestsService } from '../../../core/hr/leave-requests.service';
import { DepartmentsService } from '../../../core/hr/departments.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import { JobTitlesService } from '../../../core/hr/job-titles.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AttendanceListItemDto, AttendanceStatus } from '../../../core/models/attendance.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { DepartmentLookupItemDto } from '../../../core/models/department.model';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import type { JobTitleLookupItemDto } from '../../../core/models/job-title.model';
import type { LeaveRequestListItemDto } from '../../../core/models/leave-request.model';
import { normalizeDateOnlyField } from '../../../core/hr/attendance-dto-normalize';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { FormsModule } from '@angular/forms';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';
import {
  attendanceEmployeeName,
  attendanceInitials,
  attendanceStatusBadgeClass,
  attendanceStatusLabelKey,
  defaultAttendanceListDateRange,
  isDateRangeValid,
  formatAttendanceDate,
  formatAttendanceTime,
  pickDefaultBranchPublicId,
  resolveAttendanceListError,
} from '../attendance.util';

@Component({
  selector: 'app-attendance-management',
  imports: [TranslatePipe, RouterLink, FormsModule, AppDateInputComponent, PrintExportToolbarComponent,
    AppPaginationNavComponent,
  ],
  templateUrl: './attendance-management.component.html',
  styleUrls: ['./attendance-management.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(AttendanceRecordsService);
  private readonly leaveApi = inject(LeaveRequestsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly departmentsApi = inject(DepartmentsService);
  private readonly jobTitlesApi = inject(JobTitlesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'hr.attendance';

  protected override get reportFileName(): string {
    return 'attendance';
  }

  private readonly listRequest = new Subject<void>();
  private readonly defaultRange = defaultAttendanceListDateRange();

  protected readonly pageSize = 10;
  protected readonly maxClientRecords = 5000;

  protected readonly draftBranch = signal('');
  protected readonly draftFrom = signal(this.defaultRange.from);
  protected readonly draftTo = signal(this.defaultRange.to);
  protected readonly draftStatus = signal('');

  protected readonly appliedBranch = signal('');
  protected readonly appliedFrom = signal(this.defaultRange.from);
  protected readonly appliedTo = signal(this.defaultRange.to);
  protected readonly appliedStatus = signal('');

  protected readonly pageIndex = signal(0);
  protected readonly loading = signal(false);
  protected readonly warnTruncated = signal(false);
  protected readonly leaveMergeCount = signal(0);

  protected readonly clientAllRows = signal<AttendanceListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly departments = signal<DepartmentLookupItemDto[]>([]);
  protected readonly jobTitles = signal<JobTitleLookupItemDto[]>([]);
  protected readonly employeeLookup = signal<EmployeeLookupItemDto[]>([]);

  protected readonly filteredAllRows = computed(() => {
    const all = this.clientAllRows();
    const status = this.appliedStatus().trim();
    if (!status) {
      return all;
    }
    const wanted = Number(status);
    return all.filter((r) => Number(r.status) === wanted);
  });

  protected readonly displayRows = computed(() => {
    const idx = this.pageIndex();
    const ps = this.pageSize;
    return this.filteredAllRows().slice(idx * ps, idx * ps + ps);
  });

  protected readonly effectiveTotalCount = computed(() => this.filteredAllRows().length);

  protected readonly effectiveTotalPages = computed(() => {
    const n = this.filteredAllRows().length;
    return n > 0 ? Math.ceil(n / this.pageSize) : 0;
  });

  protected readonly pageSlice = computed(() => {
    const total = this.effectiveTotalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    const slice = this.displayRows();
    if (total === 0 || slice.length === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    const from = idx * ps + 1;
    const to = Math.min(total, (idx + 1) * ps);
    return { from, to, idx, slice };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('attendanceManagement.noPermission'), 'attendance-management-perm-0');
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          const branchId = this.appliedBranch().trim();
          if (!branchId) {
            this.clientAllRows.set([]);
            this.totalCount.set(0);
            this.totalPages.set(0);
            this.leaveMergeCount.set(0);
            this.error.set(this.i18n.translate('attendanceManagement.branchRequired'));
            return EMPTY;
          }
          this.loading.set(true);
          this.warnTruncated.set(false);
          this.leaveMergeCount.set(0);

          const from = this.appliedFrom();
          const to = this.appliedTo();
          return forkJoin({
            records: this.api.fetchAllInRange(branchId, from, to, 200, this.maxClientRecords),
            leaves: this.leaveApi
              .fetchAllApprovedInRange(branchId, from, to, 200, this.maxClientRecords)
              .pipe(catchError(() => of([] as LeaveRequestListItemDto[]))),
          }).pipe(
            map(({ records, leaves }) =>
              mergeApprovedLeaveIntoAttendanceRecords(records, leaves, {
                rangeFrom: from,
                rangeTo: to,
                noteForLeave: (leave) => this.leaveSyncNote(leave),
              }),
            ),
            finalize(() => this.loading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (items) => {
          if (!items) {
            return;
          }
          this.clientAllRows.set(items);
          this.totalCount.set(items.length);
          this.totalPages.set(items.length > 0 ? Math.ceil(items.length / this.pageSize) : 0);
          this.leaveMergeCount.set(countSyntheticLeaveRows(items));
          if (items.length >= this.maxClientRecords) {
            this.warnTruncated.set(true);
          }
        },
        error: (err: unknown) => {
          this.clientAllRows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.leaveMergeCount.set(0);
          this.error.set(resolveAttendanceListError(err, this.i18n));
        },
      });

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        filter((e) => {
          const url = e.urlAfterRedirects;
          return url.includes('/hr/attendance') && !url.includes('/attendance-reports') && !url.includes('/attendance/new') && !/attendance\/[^/]+\/edit/.test(url);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.applyQueryParamsToFilters();
        if (this.appliedBranch().trim()) {
          this.requestListLoad();
        }
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.view);
  }

  protected hasCreatePermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.create);
  }

  protected hasImportPermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.import);
  }

  protected hasEditPermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.edit);
  }

  protected displayName(row: AttendanceListItemDto): string {
    const lookup = this.employeeLookup().find(
      (e) => (normalizeGuidString(e.publicId) || e.publicId) === row.employeePublicId,
    );
    const fallback = lookup
      ? this.i18n.lang() === 'en'
        ? lookup.displayNameEn
        : lookup.displayNameAr
      : undefined;
    return attendanceEmployeeName(row, this.i18n.lang(), fallback);
  }

  protected initials(row: AttendanceListItemDto): string {
    return attendanceInitials(this.displayName(row));
  }

  protected jobTitleLabel(row: AttendanceListItemDto): string {
    const pid = row.jobTitlePublicId?.trim();
    if (!pid) {
      return '—';
    }
    const key = normalizeGuidString(pid) || pid;
    const j = this.jobTitles().find((x) => (normalizeGuidString(x.publicId) || x.publicId) === key);
    if (!j) {
      return '—';
    }
    return this.i18n.lang() === 'en' ? j.nameEn : j.nameAr;
  }

  protected statusLabelKey(status: AttendanceStatus): string {
    return attendanceStatusLabelKey(status);
  }

  protected statusBadgeClass(status: AttendanceStatus): string {
    return attendanceStatusBadgeClass(status);
  }

  protected formatDate(iso: string): string {
    return formatAttendanceDate(iso, this.i18n.lang());
  }

  protected formatTime(iso: string | null): string {
    return formatAttendanceTime(iso, this.i18n.lang());
  }

  protected overtimeLabel(hours: number | null): string {
    if (hours === null || hours === undefined || hours <= 0) {
      return this.i18n.translate('attendanceManagement.noOvertime');
    }
    return this.i18n.translate('attendanceManagement.overtimeHours', { hours: String(hours) });
  }

  protected applyFilters(): void {
    const branch = this.draftBranch().trim() || pickDefaultBranchPublicId(this.branches());
    if (!branch) {
      this.error.set(this.i18n.translate('attendanceManagement.branchRequired'));
      return;
    }
    const from = normalizeDateOnlyField(this.draftFrom());
    const to = normalizeDateOnlyField(this.draftTo());
    if (!isDateRangeValid(from, to)) {
      this.error.set(this.i18n.translate('attendanceManagement.errorDateRange'));
      return;
    }
    this.draftBranch.set(branch);
    this.appliedBranch.set(branch);
    this.draftFrom.set(from);
    this.draftTo.set(to);
    this.appliedFrom.set(from);
    this.appliedTo.set(to);
    this.appliedStatus.set(this.draftStatus());
    this.pageIndex.set(0);
    this.loadEmployeeLookups();
    this.requestListLoad();
  }

  protected onDraftBranchChange(value: string): void {
    this.draftBranch.set(value);
  }

  protected onDraftFromChange(value: string): void {
    this.draftFrom.set(value);
  }

  protected onDraftToChange(value: string): void {
    this.draftTo.set(value);
  }

  protected onDraftStatusChange(value: string): void {
    this.draftStatus.set(value);
    this.appliedStatus.set(value);
    this.pageIndex.set(0);
  }

  protected refresh(): void {
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    const branch = this.appliedBranch().trim() || this.draftBranch().trim();
    void this.router.navigate(['/app/hr/attendance/new'], {
      queryParams: branch
        ? {
            branch,
            workDate: this.appliedTo() || this.draftTo(),
          }
        : undefined,
    });
  }

  protected isLeaveSyncedRow(row: AttendanceListItemDto): boolean {
    return isSyntheticLeaveAttendanceRecord(row.publicId);
  }

  protected openEdit(row: AttendanceListItemDto): void {
    if (!this.hasEditPermission() || this.isLeaveSyncedRow(row)) {
      return;
    }
    void this.router.navigate(['/app/hr/attendance', row.publicId, 'edit'], {
      queryParams: this.appliedBranch().trim() ? { branch: this.appliedBranch() } : undefined,
    });
  }

  protected printList(): void {
    if (this.filteredAllRows().length === 0) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (this.filteredAllRows().length === 0) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (this.filteredAllRows().length === 0) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (this.filteredAllRows().length === 0) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const rows = this.filteredAllRows();
    const headers = [
      this.i18n.translate('attendanceManagement.colEmployee'),
      this.i18n.translate('attendanceManagement.colDate'),
      this.i18n.translate('attendanceManagement.colCheckIn'),
      this.i18n.translate('attendanceManagement.colCheckOut'),
      this.i18n.translate('attendanceManagement.colStatus'),
      this.i18n.translate('attendanceManagement.colOvertime'),
      this.i18n.translate('attendanceManagement.colNotes'),
    ];
    return mapListRowsToDocument({
      title: this.i18n.translate('attendanceManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: rows.map((r) => ({
        cells: [
          this.displayName(r),
          r.workDate,
          this.formatTime(r.checkInAt),
          this.formatTime(r.checkOutAt),
          this.i18n.translate(this.statusLabelKey(r.status)),
          r.overtimeHours != null ? String(r.overtimeHours) : '',
          r.notes ?? '',
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.effectiveTotalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
  }

  private leaveSyncNote(leave: LeaveRequestListItemDto): string {
    const typeName =
      this.i18n.lang() === 'en'
        ? leave.leaveTypeNameEn || leave.leaveTypeNameAr
        : leave.leaveTypeNameAr || leave.leaveTypeNameEn;
    return this.i18n.translate('attendanceManagement.leaveSyncNote', {
      leaveType: typeName,
      from: leave.fromDate,
      to: leave.toDate,
    });
  }

  private ensureUserThenLoad(): void {
    this.departmentsApi
      .lookup()
      .pipe(catchError(() => of([] as DepartmentLookupItemDto[])))
      .subscribe((items) => this.departments.set(items));

    this.jobTitlesApi
      .lookup()
      .pipe(catchError(() => of([] as JobTitleLookupItemDto[])))
      .subscribe((items) => this.jobTitles.set(items));

    const startList = () => {
      if (!this.hasViewPermission()) {
        return;
      }
      this.applyQueryParamsToFilters();
      this.ensureDefaultBranchSelected();
      this.loadEmployeeLookups();
      if (this.appliedBranch().trim()) {
        this.requestListLoad();
      } else {
        this.error.set(this.i18n.translate('attendanceManagement.branchRequired'));
      }
    };

    const runWithAuth = () => {
      const u = this.auth.user();
      if (u?.permissions?.length) {
        startList();
        return;
      }
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: startList,
        error: startList,
      });
    };

    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])))
      .subscribe((items) => {
        this.branches.set(items);
        this.ensureDefaultBranchSelected();
        runWithAuth();
      });
  }

  private loadEmployeeLookups(): void {
    const branchId = this.appliedBranch().trim();
    if (!branchId) {
      this.employeeLookup.set([]);
      return;
    }
    this.employeesApi
      .lookup(branchId)
      .pipe(catchError(() => of([] as EmployeeLookupItemDto[])))
      .subscribe((items) => this.employeeLookup.set(items));
  }

  private refreshData(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loadEmployeeLookups();
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    if (!this.appliedBranch().trim()) {
      this.error.set(this.i18n.translate('attendanceManagement.branchRequired'));
      return;
    }
    this.listRequest.next();
  }

  private applyQueryParamsToFilters(): void {
    const qp = this.route.snapshot.queryParamMap;
    const branch = qp.get('branch')?.trim();
    const from = normalizeDateOnlyField(qp.get('from') ?? '');
    const to = normalizeDateOnlyField(qp.get('to') ?? '');
    const status = qp.get('status')?.trim() ?? '';

    if (branch) {
      this.draftBranch.set(branch);
      this.appliedBranch.set(branch);
    }
    if (from) {
      this.draftFrom.set(from);
      this.appliedFrom.set(from);
    }
    if (to) {
      this.draftTo.set(to);
      this.appliedTo.set(to);
    }
    if (status) {
      this.draftStatus.set(status);
      this.appliedStatus.set(status);
    } else if (branch || from || to) {
      this.draftStatus.set('');
      this.appliedStatus.set('');
    }
  }

  private ensureDefaultBranchSelected(): void {
    if (this.draftBranch().trim() && this.appliedBranch().trim()) {
      return;
    }
    const defaultId = pickDefaultBranchPublicId(this.branches());
    if (!defaultId) {
      return;
    }
    if (!this.draftBranch().trim()) {
      this.draftBranch.set(defaultId);
    }
    if (!this.appliedBranch().trim()) {
      this.appliedBranch.set(defaultId);
    }
  }
}
