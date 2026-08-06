import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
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
import { EMPTY, Subject, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import {
  LEAVE_REQUEST_PENDING,
  type LeaveRequestListItemDto,
  type LeaveRequestStatus,
} from '../../../core/models/leave-request.model';
import { LEAVE_REQUEST_PERMISSIONS, authHasLeaveRequestPermission } from '../../../core/hr/leave-request-permissions';
import { authHasModuleApprovePermission } from '../../../core/permissions/document-action-permissions';
import { LeaveRequestsService } from '../../../core/hr/leave-requests.service';
import { LeaveTypesService } from '../../../core/hr/leave-types.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { LeaveTypeLookupItemDto } from '../../../core/models/leave-type.model';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import {
  formatLeaveRequestDate,
  leaveRequestStatusBadgeClass,
  leaveRequestStatusLabelKey,
  resolveLeaveRequestError,
} from '../leave-request.util';

type LeaveRequestTab = 'all' | 'mine' | 'pending' | 'archive';

@Component({
  selector: 'app-leave-request-management',
  imports: [TranslatePipe],
  templateUrl: './leave-request-management.component.html',
  styleUrls: ['./leave-request-management.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveRequestManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(LeaveRequestsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly leaveTypesApi = inject(LeaveTypesService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly listRequest = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly activeTab = signal<LeaveRequestTab>('pending');
  protected readonly statusFilter = signal('');
  protected readonly leaveTypeFilter = signal('');
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');
  protected readonly pageIndex = signal(0);

  protected readonly loading = signal(false);  protected readonly rows = signal<LeaveRequestListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly rowBusyPublicId = signal<string | null>(null);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly leaveTypes = signal<LeaveTypeLookupItemDto[]>([]);
  protected readonly branchPublicId = signal<string | null>(null);

  protected readonly formatDate = formatLeaveRequestDate;
  protected readonly statusLabelKey = leaveRequestStatusLabelKey;
  protected readonly statusBadgeClass = leaveRequestStatusBadgeClass;

  protected readonly filteredRows = computed(() => {
    const leaveType = this.leaveTypeFilter().trim();
    const tab = this.activeTab();
    return this.rows().filter((row) => {
      if (leaveType && row.leaveTypePublicId !== leaveType) {
        return false;
      }
      if (tab === 'archive') {
        return row.status !== LEAVE_REQUEST_PENDING;
      }
      return true;
    });
  });

  protected readonly pageSlice = computed(() => {
    const slice = this.filteredRows();
    const total = this.totalCount();
    const idx = this.pageIndex();
    if (total === 0 || slice.length === 0) {
      return { from: 0, to: 0, idx, slice };
    }
    return {
      from: idx * this.pageSize + 1,
      to: Math.min(total, idx * this.pageSize + slice.length),
      idx,
      slice,
    };
  });

  protected readonly pageNumbers = computed(() => {
    const n = this.totalPages();
    return n > 0 ? Array.from({ length: n }, (_, i) => i + 1) : [];
  });

  protected readonly pendingCount = computed(() => this.rows().filter((row) => row.status === LEAVE_REQUEST_PENDING).length);
  protected readonly totalRequestedDays = computed(() =>
    this.filteredRows().reduce((sum, row) => sum + row.requestedDays, 0),
  );

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('leaveRequests.noPermission'), 'leave-request-management-perm-0');
      }
    });

    this.listRequest
      .pipe(
        switchMap(() => {
          const branchPublicId = this.branchPublicId();
          if (!this.hasViewPermission() || !branchPublicId) {
            return EMPTY;
          }
          this.loading.set(true);          return this.api
            .listPaged({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              branchPublicId,
              status: this.effectiveStatus(),
              fromDate: this.fromDate() || null,
              toDate: this.toDate() || null,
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
          this.error.set(resolveLeaveRequestError(err, this.i18n));
        },
      });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasViewPermission(): boolean {
    return authHasLeaveRequestPermission(this.auth, LEAVE_REQUEST_PERMISSIONS.view);
  }

  protected hasCreatePermission(): boolean {
    return authHasLeaveRequestPermission(this.auth, LEAVE_REQUEST_PERMISSIONS.create);
  }

  protected hasEditPermission(): boolean {
    return authHasLeaveRequestPermission(this.auth, LEAVE_REQUEST_PERMISSIONS.edit);
  }

  protected hasApprovePermission(): boolean {
    return authHasModuleApprovePermission(this.auth, 'hr.leave-request');
  }

  protected rowActionsBlocked(row: LeaveRequestListItemDto): boolean {
    return this.rowBusyPublicId() === row.publicId || this.loading();
  }

  protected displayName(row: LeaveRequestListItemDto): string {
    const lookup = this.employees().find((employee) => employee.publicId === row.employeePublicId);
    const ar = row.employeeNameAr || lookup?.displayNameAr || '';
    const en = row.employeeNameEn || lookup?.displayNameEn || '';
    return this.i18n.lang() === 'en' ? en || ar || row.employeeCode : ar || en || row.employeeCode;
  }

  protected departmentLabel(row: LeaveRequestListItemDto): string {
    const name = this.i18n.lang() === 'en' ? row.departmentNameEn : row.departmentNameAr;
    return name || '—';
  }

  protected leaveTypeLabel(row: LeaveRequestListItemDto): string {
    const lookup = this.leaveTypes().find((leaveType) => leaveType.publicId === row.leaveTypePublicId);
    const ar = row.leaveTypeNameAr || lookup?.nameAr || '';
    const en = row.leaveTypeNameEn || lookup?.nameEn || '';
    return this.i18n.lang() === 'en' ? en || ar || '—' : ar || en || '—';
  }

  protected initials(row: LeaveRequestListItemDto): string {
    const parts = this.displayName(row).split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return this.displayName(row).slice(0, 2).toUpperCase() || '?';
  }

  protected setTab(tab: LeaveRequestTab): void {
    this.activeTab.set(tab);
    this.statusFilter.set(tab === 'pending' ? String(LEAVE_REQUEST_PENDING) : '');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onStatusChange(value: string): void {
    this.statusFilter.set(value);
    this.activeTab.set(value === String(LEAVE_REQUEST_PENDING) ? 'pending' : 'all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected onLeaveTypeChange(value: string): void {
    this.leaveTypeFilter.set(value);
    this.pageIndex.set(0);
  }

  protected onDateChange(kind: 'from' | 'to', value: string): void {
    if (kind === 'from') {
      this.fromDate.set(value);
    } else {
      this.toDate.set(value);
    }
  }

  protected applyFilters(): void {
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected clearFilters(): void {
    this.statusFilter.set('');
    this.leaveTypeFilter.set('');
    this.fromDate.set('');
    this.toDate.set('');
    this.activeTab.set('all');
    this.pageIndex.set(0);
    this.refreshData();
  }

  protected openCreate(): void {
    if (this.hasCreatePermission()) {
      void this.router.navigateByUrl('/app/hr/leave-requests/new');
    }
  }

  protected openDetails(row: LeaveRequestListItemDto): void {
    void this.router.navigate(['/app/hr/leave-requests', row.publicId]);
  }

  protected approve(row: LeaveRequestListItemDto): void {
    if (!this.hasApprovePermission() || row.status !== LEAVE_REQUEST_PENDING) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .approve(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  protected reject(row: LeaveRequestListItemDto): void {
    if (!this.hasApprovePermission() || row.status !== LEAVE_REQUEST_PENDING) {
      return;
    }
    this.rowBusyPublicId.set(row.publicId);
    this.api
      .reject(row.publicId)
      .pipe(finalize(() => this.rowBusyPublicId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.refreshData(),
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  protected goPage(p: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, p)));
    this.refreshData();
  }

  private ensureUserThenLoad(): void {
    const load = () => this.bootstrap();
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

  private bootstrap(): void {
    const branchPublicId = this.auth.getSessionBranchPublicId();
    this.branchPublicId.set(branchPublicId);
    if (!branchPublicId) {
      this.error.set(this.i18n.translate('leaveRequests.errorBranchRequired'));
      return;
    }
    forkJoin({
      employees: this.employeesApi.lookup(branchPublicId).pipe(catchError(() => of([]))),
      leaveTypes: this.leaveTypesApi.lookup().pipe(catchError(() => of([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ employees, leaveTypes }) => {
          this.employees.set(employees);
          this.leaveTypes.set(leaveTypes);
          this.refreshData();
        },
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  private refreshData(): void {
    this.listRequest.next();
  }

  private effectiveStatus(): LeaveRequestStatus | null {
    const value = Number(this.statusFilter());
    return value === 1 || value === 2 || value === 3 || value === 4 ? (value as LeaveRequestStatus) : null;
  }
}
