import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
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
import { HR_APPROVAL_NAV_PERMISSION_ALIASES } from '../../../core/hr/hr-nav-permissions';
import { authHasHrRequestEditForType } from '../../../core/hr/hr-request-permissions';
import { HrRequestsService } from '../../../core/hr/hr-requests.service';
import { LEAVE_REQUEST_PERMISSIONS, authHasLeaveRequestPermission } from '../../../core/hr/leave-request-permissions';
import { LeaveRequestsService } from '../../../core/hr/leave-requests.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { HrApprovalRow, HrApprovalSourceFilter } from '../../../core/models/hr-approval.model';
import { HR_REQUEST_STATUS, HR_REQUEST_TYPE, type HrRequestType } from '../../../core/models/hr-request.model';
import { LEAVE_REQUEST_PENDING } from '../../../core/models/leave-request.model';
import { HrBentoCardComponent } from '../design/hr-bento-card/hr-bento-card.component';
import { HrFilterBarComponent } from '../design/hr-filter-bar/hr-filter-bar.component';
import { HrPageHeaderComponent } from '../design/hr-page-header/hr-page-header.component';
import {
  isHrApprovalPending,
  mapHrRequestToApprovalRow,
  mapLeaveRequestToApprovalRow,
  resolveHrApprovalError,
} from './hr-approval.util';

@Component({
  selector: 'app-hr-approvals',
  imports: [TranslatePipe, HrPageHeaderComponent, HrBentoCardComponent, HrFilterBarComponent,
    AppPaginationNavComponent,
  ],
  templateUrl: './hr-approvals.component.html',
  styleUrl: './hr-approvals.component.scss',
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrApprovalsComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly HR_REQUEST_TYPE = HR_REQUEST_TYPE;
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly hrApi = inject(HrRequestsService);
  private readonly leaveApi = inject(LeaveRequestsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh$ = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly loading = signal(false);
  protected readonly allRows = signal<HrApprovalRow[]>([]);
  protected readonly pageIndex = signal(0);
  protected readonly search = signal('');
  protected readonly sourceFilter = signal<HrApprovalSourceFilter>('all');
  protected readonly hrTypeFilter = signal('');
  protected readonly busyId = signal<string | null>(null);
  protected readonly branchPublicId = signal<string | null>(null);

  protected readonly hrPendingCount = signal(0);
  protected readonly leavePendingCount = signal(0);
  protected readonly totalPendingCount = computed(() => this.hrPendingCount() + this.leavePendingCount());

  protected readonly rejectTarget = signal<HrApprovalRow | null>(null);
  protected readonly rejectReason = signal('');
  protected readonly rejectError = signal<string | null>(null);

  protected readonly requestTypes: HrRequestType[] = [
    HR_REQUEST_TYPE.loan,
    HR_REQUEST_TYPE.mission,
    HR_REQUEST_TYPE.overtime,
    HR_REQUEST_TYPE.permission,
    HR_REQUEST_TYPE.attendanceAdjustment,
    HR_REQUEST_TYPE.allowance,
    HR_REQUEST_TYPE.certificate,
    HR_REQUEST_TYPE.shiftChange,
  ];

  protected readonly filteredRows = computed(() => {
    const term = this.search().trim().toLowerCase();
    const source = this.sourceFilter();
    const hrType = this.hrTypeFilter();
    return this.allRows().filter((row) => {
      if (source !== 'all' && row.source !== source) {
        return false;
      }
      if (hrType && row.source === 'hr-request' && String(row.hrRequestType) !== hrType) {
        return false;
      }
      if (!term) {
        return true;
      }
      const haystack = [row.employeeLabel, row.subtitle ?? '', row.typeLabel, row.dateLabel]
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  });

  protected readonly totalCount = computed(() => this.filteredRows().length);
  protected readonly totalPages = computed(() => {
    const total = this.totalCount();
    return total === 0 ? 0 : Math.ceil(total / this.pageSize);
  });
  protected readonly pageRows = computed(() => {
    const idx = this.pageIndex();
    const start = idx * this.pageSize;
    return this.filteredRows().slice(start, start + this.pageSize);
  });
  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    const slice = this.pageRows();
    if (total === 0) {
      return { from: 0, to: 0, idx };
    }
    return {
      from: idx * this.pageSize + 1,
      to: idx * this.pageSize + slice.length,
      idx,
    };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('hrApprovals.noPermission'), 'hr-approvals-perm-0');
      }
    });

    this.refresh$
      .pipe(
        switchMap(() => {
          if (!this.hasViewPermission()) {
            return EMPTY;
          }
          const branchPublicId = this.branchPublicId();
          const source = this.sourceFilter();
          const hrType = this.toHrType(this.hrTypeFilter());
          const needsLeave = source === 'all' || source === 'leave-request';
          if (needsLeave && !branchPublicId) {
            this.error.set(this.i18n.translate('hrApprovals.errorBranchRequired'));
            this.allRows.set([]);
            return EMPTY;
          }
          this.loading.set(true);
          const hr$ =
            source === 'leave-request'
              ? of({ items: [], totalCount: 0 })
              : this.hrApi
                  .list({
                    pageNumber: 1,
                    pageSize: 100,
                    status: HR_REQUEST_STATUS.pendingApproval,
                    requestType: hrType,
                  })
                  .pipe(catchError(() => of({ items: [], totalCount: 0, totalPages: 0, pageNumber: 1, pageSize: 100 })));
          const leave$ =
            source === 'hr-request' || !branchPublicId
              ? of({ items: [], totalCount: 0 })
              : this.leaveApi
                  .listPaged({
                    pageNumber: 1,
                    pageSize: 100,
                    branchPublicId,
                    status: LEAVE_REQUEST_PENDING,
                  })
                  .pipe(catchError(() => of({ items: [], totalCount: 0, totalPages: 0, pageNumber: 1, pageSize: 100 })));
          return forkJoin({ hr: hr$, leave: leave$ }).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ hr, leave }) => {
          const lang = this.i18n.lang();
          const merged: HrApprovalRow[] = [
            ...(hr.items ?? []).map((row) => mapHrRequestToApprovalRow(row, lang)),
            ...(leave.items ?? []).map((row) => mapLeaveRequestToApprovalRow(row, lang, this.i18n)),
          ].sort((a, b) => b.sortDate.localeCompare(a.sortDate));
          this.allRows.set(merged);
        },
        error: (err: unknown) => {
          this.allRows.set([]);
          this.error.set(resolveHrApprovalError(err, this.i18n));
        },
      });

    afterNextRender(() => {
      this.branchPublicId.set(this.auth.getSessionBranchPublicId());
      this.ensureUserThenLoad();
      this.loadSummary();
    });
  }

  protected hasViewPermission(): boolean {
    return HR_APPROVAL_NAV_PERMISSION_ALIASES.some(
      (code) => this.auth.hasPermission(code) || this.auth.tokenHasPermission(code),
    );
  }

  protected canAct(row: HrApprovalRow): boolean {
    if (!isHrApprovalPending(row) || this.busyId()) {
      return false;
    }
    if (row.source === 'leave-request') {
      return authHasLeaveRequestPermission(this.auth, LEAVE_REQUEST_PERMISSIONS.edit);
    }
    if (row.hrRequestType !== undefined) {
      return authHasHrRequestEditForType(this.auth, row.hrRequestType);
    }
    return false;
  }

  protected showHrTypeFilter(): boolean {
    const source = this.sourceFilter();
    return source === 'all' || source === 'hr-request';
  }

  protected hrTypeLabel(type: HrRequestType): string {
    const lang = this.i18n.lang();
    const ar: Record<HrRequestType, string> = {
      [HR_REQUEST_TYPE.loan]: 'سلفة',
      [HR_REQUEST_TYPE.mission]: 'مأمورية',
      [HR_REQUEST_TYPE.overtime]: 'عمل إضافي',
      [HR_REQUEST_TYPE.permission]: 'استئذان',
      [HR_REQUEST_TYPE.attendanceAdjustment]: 'تسوية حضور',
      [HR_REQUEST_TYPE.allowance]: 'بدل',
      [HR_REQUEST_TYPE.certificate]: 'شهادة',
      [HR_REQUEST_TYPE.shiftChange]: 'تغيير وردية',
    };
    const en: Record<HrRequestType, string> = {
      [HR_REQUEST_TYPE.loan]: 'Loan',
      [HR_REQUEST_TYPE.mission]: 'Mission',
      [HR_REQUEST_TYPE.overtime]: 'Overtime',
      [HR_REQUEST_TYPE.permission]: 'Permission',
      [HR_REQUEST_TYPE.attendanceAdjustment]: 'Attendance adjustment',
      [HR_REQUEST_TYPE.allowance]: 'Allowance',
      [HR_REQUEST_TYPE.certificate]: 'Certificate',
      [HR_REQUEST_TYPE.shiftChange]: 'Shift change',
    };
    return lang === 'en' ? en[type] : ar[type];
  }

  protected applyFilters(): void {
    this.pageIndex.set(0);
    this.refresh();
  }

  protected onSourceChange(value: string): void {
    this.sourceFilter.set(value as HrApprovalSourceFilter);
    this.applyFilters();
  }

  protected goPage(index: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, index)));
  }

  protected openDetails(row: HrApprovalRow): void {
    if (row.source === 'leave-request') {
      void this.router.navigate(['/app/hr/leave-requests', row.publicId]);
      return;
    }
    void this.router.navigate(['/app/hr/requests', row.publicId]);
  }

  protected approve(row: HrApprovalRow): void {
    if (!this.canAct(row)) {
      return;
    }
    this.busyId.set(row.publicId);
    const req =
      row.source === 'leave-request'
        ? this.leaveApi.approve(row.publicId)
        : this.hrApi.approve(row.publicId);
    req.pipe(finalize(() => this.busyId.set(null)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.success.set(this.i18n.translate('hrApprovals.approveSuccess'));
        this.loadSummary();
        this.refresh();
      },
      error: (err: unknown) => this.error.set(resolveHrApprovalError(err, this.i18n)),
    });
  }

  protected openRejectModal(row: HrApprovalRow): void {
    if (!this.canAct(row)) {
      return;
    }
    this.rejectTarget.set(row);
    this.rejectReason.set('');
    this.rejectError.set(null);
  }

  protected closeRejectModal(): void {
    this.rejectTarget.set(null);
    this.rejectReason.set('');
    this.rejectError.set(null);
  }

  protected confirmReject(): void {
    const row = this.rejectTarget();
    if (!row || !this.canAct(row)) {
      return;
    }
    if (row.source === 'hr-request' && !this.rejectReason().trim()) {
      this.rejectError.set(this.i18n.translate('hrApprovals.rejectReasonRequired'));
      return;
    }
    this.busyId.set(row.publicId);
    const req =
      row.source === 'leave-request'
        ? this.leaveApi.reject(row.publicId)
        : this.hrApi.reject(row.publicId, this.rejectReason());
    req.pipe(finalize(() => this.busyId.set(null)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.closeRejectModal();
        this.success.set(this.i18n.translate('hrApprovals.rejectSuccess'));
        this.loadSummary();
        this.refresh();
      },
      error: (err: unknown) => this.rejectError.set(resolveHrApprovalError(err, this.i18n)),
    });
  }

  private loadSummary(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.hrApi
      .getSummary()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => this.hrPendingCount.set(s.pendingApproval),
        error: () => this.hrPendingCount.set(0),
      });
    const branchPublicId = this.branchPublicId();
    if (!branchPublicId) {
      this.leavePendingCount.set(0);
      return;
    }
    this.leaveApi
      .listPaged({ pageNumber: 1, pageSize: 1, branchPublicId, status: LEAVE_REQUEST_PENDING })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => this.leavePendingCount.set(p.totalCount ?? 0),
        error: () => this.leavePendingCount.set(0),
      });
  }

  private ensureUserThenLoad(): void {
    const user = this.auth.user();
    if (user?.permissions?.length) {
      this.refresh();
      return;
    }
    this.auth
      .loadCurrentUser()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.branchPublicId.set(this.auth.getSessionBranchPublicId());
          this.refresh();
          this.loadSummary();
        },
        error: () => this.refresh(),
      });
  }

  private refresh(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.refresh$.next();
  }

  private toHrType(value: string): HrRequestType | null {
    const parsed = Number(value);
    return this.requestTypes.includes(parsed as HrRequestType) ? (parsed as HrRequestType) : null;
  }
}
