import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { I18nService } from '../../../core/i18n/i18n.service';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { DepartmentsService } from '../../../core/hr/departments.service';
import {
  EMPLOYEE_PERMISSIONS,
  authHasEmployeePermission,
} from '../../../core/hr/employee-permissions';
import { mapListRowsToDocument } from '../../../core/print-export/mappers/list-rows.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { EmployeesService } from '../../../core/hr/employees.service';
import { JobTitlesService } from '../../../core/hr/job-titles.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { DepartmentLookupItemDto } from '../../../core/models/department.model';
import type {
  EmployeeListItemDto,
  EmploymentStatusType,
} from '../../../core/models/employee.model';
import type { JobTitleLookupItemDto } from '../../../core/models/job-title.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { resolveEmployeeListError } from '../employee.util';

@Component({
  selector: 'app-employee-management',
  imports: [TranslatePipe, PrintExportToolbarComponent],
  templateUrl: './employee-management.component.html',
  styleUrls: ['./employee-management.component.scss', '../design/hr-design-shared.scss'],
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeManagementComponent extends BaseReportComponent {
  protected readonly error = createToastErrorSignal();
  protected readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(EmployeesService);
  private readonly departmentsApi = inject(DepartmentsService);
  private readonly jobTitlesApi = inject(JobTitlesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'hr.employee';

  protected override get reportFileName(): string {
    return 'employees';
  }

  private readonly listRequest = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly branchFilter = signal('');
  protected readonly departmentFilter = signal('');
  protected readonly statusFilter = signal('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);  protected readonly rows = signal<EmployeeListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly departments = signal<DepartmentLookupItemDto[]>([]);
  protected readonly jobTitles = signal<JobTitleLookupItemDto[]>([]);

  protected readonly filteredRows = computed(() => {
    const deptId = normalizeGuidString(this.departmentFilter()) || this.departmentFilter().trim();
    const status = this.statusFilter();
    return this.rows().filter((row) => {
      if (deptId) {
        const rowDept = normalizeGuidString(row.departmentPublicId ?? '') || row.departmentPublicId;
        if (rowDept !== deptId) {
          return false;
        }
      }
      if (status && String(row.employmentStatus) !== status) {
        return false;
      }
      return true;
    });
  });

  protected readonly pageSlice = computed(() => {
    const slice = this.filteredRows();
    const total = this.totalCount();
    const idx = this.pageIndex();
    const ps = this.pageSize;
    if (total === 0 || slice.length === 0) {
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

  protected readonly hasActiveFilters = computed(
    () =>
      !!this.branchFilter().trim() ||
      !!this.departmentFilter().trim() ||
      !!this.statusFilter().trim(),
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('employeeManagement.noPermission'), 'employee-management-perm-0');
      }
    });

    super();
    this.listRequest
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          this.loading.set(true);          const branchId = this.branchFilter().trim() || null;
          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
              branchPublicId: branchId,
              includeDeleted: false,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => {
          this.rows.set(pr.items ?? []);
          this.totalCount.set(pr.totalCount ?? 0);
          this.totalPages.set(pr.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveEmployeeListError(err, this.i18n));
        },
      });

    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });

    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) {
        clearTimeout(this.searchDebounceId);
      }
    });
  }

  protected hasViewPermission(): boolean {
    return authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.view);
  }

  protected needsReloginForView(): boolean {
    return (
      this.auth.needsReloginForApiPermission(EMPLOYEE_PERMISSIONS.view) ||
      this.auth.needsReloginForApiPermission('hr.employee.view')
    );
  }

  protected hasEditPermission(): boolean {
    return authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.edit);
  }

  protected hasCreatePermission(): boolean {
    return authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.create);
  }

  protected hasDeletePermission(): boolean {
    return authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.delete);
  }

  protected rowActionsBlocked(row: EmployeeListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected displayName(row: EmployeeListItemDto): string {
    if (this.i18n.lang() === 'en') {
      return `${row.firstNameEn} ${row.lastNameEn}`.trim() || `${row.firstNameAr} ${row.lastNameAr}`.trim();
    }
    return `${row.firstNameAr} ${row.lastNameAr}`.trim() || `${row.firstNameEn} ${row.lastNameEn}`.trim();
  }

  protected initials(row: EmployeeListItemDto): string {
    const name = this.displayName(row);
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase() || '?';
  }

  protected departmentLabel(row: EmployeeListItemDto): string {
    const pid = row.departmentPublicId?.trim();
    if (!pid) {
      return '—';
    }
    const key = normalizeGuidString(pid) || pid;
    const d = this.departments().find((x) => (normalizeGuidString(x.publicId) || x.publicId) === key);
    if (!d) {
      return '—';
    }
    return this.i18n.lang() === 'en' ? d.nameEn : d.nameAr;
  }

  protected jobTitleLabel(row: EmployeeListItemDto): string {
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

  protected statusLabelKey(status: EmploymentStatusType): string {
    switch (status) {
      case 2:
        return 'employeeManagement.statusOnProbation';
      case 3:
        return 'employeeManagement.statusOnLeave';
      case 4:
        return 'employeeManagement.statusSuspended';
      case 5:
        return 'employeeManagement.statusTerminated';
      case 6:
        return 'employeeManagement.statusResigned';
      default:
        return 'employeeManagement.statusActive';
    }
  }

  protected statusBadgeClass(status: EmploymentStatusType): string {
    switch (status) {
      case 2:
        return 'em-badge em-badge--probation';
      case 3:
        return 'em-badge em-badge--leave';
      case 4:
      case 5:
      case 6:
        return 'em-badge em-badge--muted';
      default:
        return 'em-badge em-badge--active';
    }
  }

  protected formatHireDate(iso: string): string {
    if (!iso) {
      return '—';
    }
    try {
      const d = new Date(iso + 'T00:00:00');
      return d.toLocaleDateString(this.i18n.lang() === 'en' ? 'en-GB' : 'ar-SA', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return iso;
    }
  }

  protected openCreate(): void {
    if (!this.hasCreatePermission()) {
      return;
    }
    void this.router.navigateByUrl('/app/hr/employees/new');
  }

  protected openDetails(row: EmployeeListItemDto): void {
    if (!this.hasViewPermission()) {
      return;
    }
    void this.router.navigate(['/app/hr/employees', row.publicId]);
  }

  protected openEdit(row: EmployeeListItemDto): void {
    if (!this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/hr/employees', row.publicId, 'edit']);
  }

  protected confirmDelete(row: EmployeeListItemDto): void {
    if (!this.hasDeletePermission()) {
      return;
    }
    const msg = this.i18n.translate('employeeManagement.confirmDelete');
    if (!globalThis.confirm?.(msg)) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .delete(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveEmployeeListError(err, this.i18n)),
      });
  }

  protected onSearchInput(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) {
      clearTimeout(this.searchDebounceId);
    }
    this.searchDebounceId = setTimeout(() => {
      this.searchQuery.set(this.searchInput());
      this.pageIndex.set(0);
      this.requestListLoad();
    }, 350);
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected onDepartmentChange(value: string): void {
    this.departmentFilter.set(value);
  }

  protected onStatusChange(value: string): void {
    this.statusFilter.set(value);
  }

  protected clearFilters(): void {
    this.branchFilter.set('');
    this.departmentFilter.set('');
    this.statusFilter.set('');
    this.pageIndex.set(0);
    this.requestListLoad();
  }

  protected printList(): void {
    if (this.filteredRows().length === 0) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (this.filteredRows().length === 0) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (this.filteredRows().length === 0) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (this.filteredRows().length === 0) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const rows = this.filteredRows();
    const headers = [
      this.i18n.translate('employeeManagement.colCode'),
      this.i18n.translate('employeeManagement.colEmployee'),
      this.i18n.translate('employeeManagement.colDepartment'),
      this.i18n.translate('employeeManagement.colJobTitle'),
      this.i18n.translate('employeeManagement.colHireDate'),
      this.i18n.translate('employeeManagement.colStatus'),
    ];
    return mapListRowsToDocument({
      title: this.i18n.translate('employeeManagement.pageTitle'),
      columns: headers.map((header, i) => ({ key: `col-${i}`, header, order: i, visible: true })),
      rows: rows.map((r) => ({
        cells: [
          r.employeeCode,
          this.displayName(r),
          this.departmentLabel(r),
          this.jobTitleLabel(r),
          r.hireDate,
          this.i18n.translate(this.statusLabelKey(r.employmentStatus)),
        ],
      })),
      locale: this.i18n.lang(),
    });
  }

  protected refresh(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.branchFilter.set('');
    this.departmentFilter.set('');
    this.statusFilter.set('');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.requestListLoad();
  }

  private ensureUserThenLoad(): void {
    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])))
      .subscribe((items) => this.branches.set(items));

    this.departmentsApi
      .lookup()
      .pipe(catchError(() => of([] as DepartmentLookupItemDto[])))
      .subscribe((items) => this.departments.set(items));

    this.jobTitlesApi
      .lookup()
      .pipe(catchError(() => of([] as JobTitleLookupItemDto[])))
      .subscribe((items) => this.jobTitles.set(items));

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
    this.requestListLoad();
  }

  private requestListLoad(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.listRequest.next();
  }
}
