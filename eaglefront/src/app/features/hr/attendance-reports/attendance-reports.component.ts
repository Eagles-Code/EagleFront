import { I18nService } from '../../../core/i18n/i18n.service';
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
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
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
import { mergeApprovedLeaveIntoAttendanceRecords } from '../../../core/hr/attendance-leave-merge.util';
import { AttendanceRecordsService } from '../../../core/hr/attendance-records.service';
import { LeaveRequestsService } from '../../../core/hr/leave-requests.service';
import { DepartmentsService } from '../../../core/hr/departments.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { AttendanceListItemDto } from '../../../core/models/attendance.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { DepartmentLookupItemDto } from '../../../core/models/department.model';
import type { EmployeeListItemDto } from '../../../core/models/employee.model';
import type { LeaveRequestListItemDto } from '../../../core/models/leave-request.model';
import {
  defaultAttendanceDateRange,
  monthRangeFromInput,
  pickDefaultBranchPublicId,
  resolveAttendanceReportsError,
} from '../attendance.util';
import {
  type AttendanceReportResult,
  type EmployeeAttendanceStatRow,
  computeAttendanceReport,
  disciplineBadgeClass,
  disciplineLabelKey,
} from './attendance-reports.util';

@Component({
  selector: 'app-attendance-reports',
  imports: [TranslatePipe, PrintExportToolbarComponent],
  templateUrl: './attendance-reports.component.html',
  styleUrls: ['./attendance-reports.component.scss', '../design/hr-design-shared.scss', '../../accounting-reports/rep-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttendanceReportsComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly attendanceApi = inject(AttendanceRecordsService);
  private readonly leaveApi = inject(LeaveRequestsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly departmentsApi = inject(DepartmentsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'hr.attendance';

  protected override get reportFileName(): string {
    return 'attendance-report';
  }

  private readonly defaultRange = defaultAttendanceDateRange();
  private readonly maxRecords = 5000;
  private readonly tablePageSize = 4;

  protected readonly draftBranch = signal('');
  protected readonly draftDepartment = signal('');
  protected readonly draftMonth = signal(this.defaultRange.to.slice(0, 7));
  protected readonly draftShift = signal('');

  protected readonly appliedBranch = signal('');
  protected readonly appliedDepartment = signal('');
  protected readonly appliedFrom = signal(this.defaultRange.from);
  protected readonly appliedTo = signal(this.defaultRange.to);

  protected readonly loading = signal(false);
  protected readonly report = signal<AttendanceReportResult | null>(null);
  protected readonly tableSearch = signal('');
  protected readonly tablePageIndex = signal(0);

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly departments = signal<DepartmentLookupItemDto[]>([]);

  protected readonly dayLabelKeys = [
    'attendanceReports.daySun',
    'attendanceReports.dayMon',
    'attendanceReports.dayTue',
    'attendanceReports.dayWed',
    'attendanceReports.dayThu',
  ] as const;

  protected readonly filteredTableRows = computed(() => {
    const r = this.report();
    if (!r) {
      return [];
    }
    const q = this.tableSearch().trim().toLowerCase();
    if (!q) {
      return r.employeeRows;
    }
    return r.employeeRows.filter(
      (row) =>
        row.displayName.toLowerCase().includes(q) ||
        row.employeeCode.toLowerCase().includes(q),
    );
  });

  protected readonly tableTotalPages = computed(() => {
    const n = this.filteredTableRows().length;
    return n > 0 ? Math.ceil(n / this.tablePageSize) : 0;
  });

  protected readonly tablePageRows = computed(() => {
    const rows = this.filteredTableRows();
    const idx = this.tablePageIndex();
    return rows.slice(idx * this.tablePageSize, idx * this.tablePageSize + this.tablePageSize);
  });

  protected readonly tablePageSlice = computed(() => {
    const total = this.filteredTableRows().length;
    const idx = this.tablePageIndex();
    if (total === 0) {
      return { from: 0, to: 0 };
    }
    const from = idx * this.tablePageSize + 1;
    const to = Math.min(total, (idx + 1) * this.tablePageSize);
    return { from, to };
  });

  protected readonly deptBarMax = computed(() => {
    const bars = this.report()?.departmentBars ?? [];
    return Math.max(100, ...bars.map((b) => b.rate), 1);
  });

  protected readonly weeklyMax = computed(() => {
    const buckets = this.report()?.weeklyTrend ?? [];
    return Math.max(100, ...buckets.flatMap((b) => [b.actual, b.target]), 1);
  });

  protected readonly tableTotals = computed(() => {
    const rows = this.filteredTableRows();
    return rows.reduce(
      (acc, row) => ({
        workDaysPresent: acc.workDaysPresent + row.workDaysPresent,
        workDaysTotal: acc.workDaysTotal + row.workDaysTotal,
        delayMinutes: acc.delayMinutes + row.delayMinutes,
        excusedAbsent: acc.excusedAbsent + row.excusedAbsent,
        unexcusedAbsent: acc.unexcusedAbsent + row.unexcusedAbsent,
      }),
      { workDaysPresent: 0, workDaysTotal: 0, delayMinutes: 0, excusedAbsent: 0, unexcusedAbsent: 0 },
    );
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('attendanceReports.noPermission'), 'attendance-reports-perm-0');
      }
    });

    super();
    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
  }

  protected hasViewPermission(): boolean {
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.view);
  }

  protected disciplineLabel(level: EmployeeAttendanceStatRow['discipline']): string {
    return disciplineLabelKey(level);
  }

  protected disciplineClass(level: EmployeeAttendanceStatRow['discipline']): string {
    return disciplineBadgeClass(level);
  }

  protected deptBarWidth(rate: number): string {
    const max = this.deptBarMax();
    return `${Math.round((rate / max) * 100)}%`;
  }

  protected weeklyBarHeight(value: number): string {
    const max = this.weeklyMax();
    const pct = max > 0 ? (value / max) * 100 : 0;
    return `${Math.max(4, pct)}%`;
  }

  protected applyFilters(): void {
    const branch = this.draftBranch().trim() || pickDefaultBranchPublicId(this.branches());
    if (!branch) {
      this.error.set(this.i18n.translate('attendanceManagement.branchRequired'));
      return;
    }
    this.draftBranch.set(branch);
    const range = monthRangeFromInput(this.draftMonth());
    this.appliedBranch.set(branch);
    this.appliedDepartment.set(this.draftDepartment());
    this.appliedFrom.set(range.from);
    this.appliedTo.set(range.to);
    this.tablePageIndex.set(0);
    this.loadReport();
  }

  protected onDraftBranchChange(value: string): void {
    this.draftBranch.set(value);
  }

  protected onDraftDepartmentChange(value: string): void {
    this.draftDepartment.set(value);
  }

  protected onDraftMonthChange(value: string): void {
    this.draftMonth.set(value);
  }

  protected onTableSearch(value: string): void {
    this.tableSearch.set(value);
    this.tablePageIndex.set(0);
  }

  protected openManualAbsence(): void {
    void this.router.navigate(['/app/hr/attendance/new'], { queryParams: { status: 2 } });
  }

  protected override printReport(): void {
    if (this.filteredTableRows().length === 0) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (this.filteredTableRows().length === 0) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (this.filteredTableRows().length === 0) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (this.filteredTableRows().length === 0) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const rows = this.filteredTableRows();
    const totals = this.tableTotals();
    const headers = [
      this.i18n.translate('attendanceReports.colEmployee'),
      this.i18n.translate('attendanceReports.colDepartment'),
      this.i18n.translate('attendanceReports.colWorkDays'),
      this.i18n.translate('attendanceReports.colDelay'),
      this.i18n.translate('attendanceReports.colExcusedAbsent'),
      this.i18n.translate('attendanceReports.colUnexcusedAbsent'),
      this.i18n.translate('attendanceReports.colGeneralStatus'),
    ];
    return mapListRowsToDocument({
      title: this.i18n.translate('attendanceReports.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: rows.map((r) => ({
        cells: [
          r.displayName,
          r.departmentLabel,
          `${r.workDaysPresent}/${r.workDaysTotal}`,
          String(r.delayMinutes),
          String(r.excusedAbsent),
          String(r.unexcusedAbsent),
          this.i18n.translate(this.disciplineLabel(r.discipline)),
        ],
      })),
      footerRow: rows.length
        ? {
            cells: [
              '',
              this.i18n.translate('reportsCommon.tableGrandTotal'),
              `${totals.workDaysPresent}/${totals.workDaysTotal}`,
              String(totals.delayMinutes),
              String(totals.excusedAbsent),
              String(totals.unexcusedAbsent),
              '',
            ],
          }
        : null,
      locale: this.i18n.lang(),
    });
  }

  protected goTablePage(p: number): void {
    const max = Math.max(0, this.tableTotalPages() - 1);
    this.tablePageIndex.set(Math.max(0, Math.min(max, p)));
  }

  protected tablePageNumbers(): number[] {
    const n = this.tableTotalPages();
    return Array.from({ length: n }, (_, i) => i + 1);
  }

  private ensureUserThenLoad(): void {
    this.departmentsApi
      .lookup()
      .pipe(catchError(() => of([] as DepartmentLookupItemDto[])))
      .subscribe((items) => this.departments.set(items));

    const startReport = () => {
      if (!this.hasViewPermission()) {
        return;
      }
      if (!this.draftBranch().trim()) {
        const defaultId = pickDefaultBranchPublicId(this.branches());
        if (defaultId) {
          this.draftBranch.set(defaultId);
        }
      }
      if (this.draftBranch().trim()) {
        this.applyFilters();
      } else {
        this.error.set(this.i18n.translate('attendanceManagement.branchRequired'));
      }
    };

    const runWithAuth = () => {
      const u = this.auth.user();
      if (u?.permissions?.length) {
        startReport();
        return;
      }
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: startReport,
        error: startReport,
      });
    };

    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])))
      .subscribe((items) => {
        this.branches.set(items);
        if (!this.draftBranch().trim()) {
          const defaultId = pickDefaultBranchPublicId(items);
          if (defaultId) {
            this.draftBranch.set(defaultId);
          }
        }
        runWithAuth();
      });
  }

  private loadReport(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    const branchId = this.appliedBranch().trim();
    if (!branchId) {
      this.error.set(this.i18n.translate('attendanceManagement.branchRequired'));
      return;
    }
    this.loading.set(true);
    this.report.set(null);
    const from = this.appliedFrom();
    const to = this.appliedTo();

    forkJoin({
      records: this.attendanceApi
        .fetchAllInRange(branchId, from, to, 200, this.maxRecords)
        .pipe(catchError(() => of([] as AttendanceListItemDto[]))),
      leaves: this.leaveApi
        .fetchAllApprovedInRange(branchId, from, to, 200, this.maxRecords)
        .pipe(catchError(() => of([] as LeaveRequestListItemDto[]))),
      employees: this.employeesApi
        .listPaged({
          pageNumber: 1,
          pageSize: 500,
          branchPublicId: branchId,
          includeDeleted: false,
        })
        .pipe(catchError(() => of({ items: [] as EmployeeListItemDto[], totalCount: 0, totalPages: 0, pageNumber: 1, pageSize: 500 }))),
      departments: this.departmentsApi.lookup().pipe(catchError(() => of([] as DepartmentLookupItemDto[]))),
    })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ({ records, leaves, employees, departments }) => {
          const truncated = records.length >= this.maxRecords;
          const merged = mergeApprovedLeaveIntoAttendanceRecords(records, leaves, {
            rangeFrom: from,
            rangeTo: to,
            noteForLeave: (leave) => {
              const typeName =
                this.i18n.lang() === 'en'
                  ? leave.leaveTypeNameEn || leave.leaveTypeNameAr
                  : leave.leaveTypeNameAr || leave.leaveTypeNameEn;
              return this.i18n.translate('attendanceManagement.leaveSyncNote', {
                leaveType: typeName,
                from: leave.fromDate,
                to: leave.toDate,
              });
            },
          });
          const result = computeAttendanceReport({
            records: merged,
            employees: employees.items ?? [],
            departments,
            departmentFilter: this.appliedDepartment(),
            fromDate: from,
            toDate: to,
            lang: this.i18n.lang(),
            truncated,
            dayLabelKeys: this.dayLabelKeys,
          });
          this.report.set(result);
        },
        error: (err: unknown) => this.error.set(resolveAttendanceReportsError(err, this.i18n)),
      });
  }
}
