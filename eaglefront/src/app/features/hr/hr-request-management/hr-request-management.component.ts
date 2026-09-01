import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { HrBentoCardComponent } from '../design/hr-bento-card/hr-bento-card.component';
import { HrPageHeaderComponent } from '../design/hr-page-header/hr-page-header.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, finalize, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { authHasHrRequestCreate, authHasHrRequestEdit, authHasHrRequestView } from '../../../core/hr/hr-request-permissions';
import { authHasHrRequestApproveForType } from '../../../core/permissions/document-action-permissions';
import { HrRequestsService } from '../../../core/hr/hr-requests.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { HR_REQUEST_STATUS, HR_REQUEST_TYPE, type HrRequestListItemDto, type HrRequestStatus, type HrRequestType, type HrRequestsSummaryQuery } from '../../../core/models/hr-request.model';
import {
  formatHrRequestDate,
  hrRequestStatusBadgeClass,
  hrRequestStatusLabel,
  hrRequestTypeCellClass,
  hrRequestTypeIcon,
  hrRequestTypeLabel,
  resolveHrRequestError,
} from '../hr-request.util';
import { dateRangeToUtc, normalizeFilterDateRange } from '../../../core/ui/management-summary.util';
import { AppDateInputComponent } from '../../../core/forms/inputs/app-date-input.component';

@Component({
  selector: 'app-hr-request-management',
  imports: [
    FormsModule,
    TranslatePipe,
    HrBentoCardComponent,
    HrPageHeaderComponent,
    AppPaginationNavComponent,
    AppDateInputComponent,
  ],
  templateUrl: './hr-request-management.component.html',
  styleUrls: ['./hr-request-management.component.scss'],
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrRequestManagementComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly HR_REQUEST_TYPE = HR_REQUEST_TYPE;
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(HrRequestsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh$ = new Subject<void>();

  protected readonly pageSize = 10;
  protected readonly loading = signal(false);
  protected readonly rows = signal<HrRequestListItemDto[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly pageIndex = signal(0);
  protected readonly search = signal('');
  protected readonly typeFilter = signal('');
  protected readonly statusFilter = signal(String(HR_REQUEST_STATUS.pendingApproval));
  protected readonly draftFromDate = signal('');
  protected readonly draftToDate = signal('');
  protected readonly appliedFromDate = signal('');
  protected readonly appliedToDate = signal('');
  protected readonly busyId = signal<string | null>(null);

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
  protected readonly statuses: HrRequestStatus[] = [
    HR_REQUEST_STATUS.pendingApproval,
    HR_REQUEST_STATUS.approved,
    HR_REQUEST_STATUS.rejected,
    HR_REQUEST_STATUS.cancelled,
    HR_REQUEST_STATUS.closed,
  ];

  protected readonly summary = signal({ total: 0, pendingApproval: 0, approved: 0, rejected: 0 });
  protected readonly loanCount = signal(0);
  protected readonly missionCount = signal(0);
  protected readonly overtimeCount = signal(0);
  protected readonly permissionCount = signal(0);
  protected readonly pendingCount = computed(() => this.summary().pendingApproval);
  protected readonly totalAmount = computed(() => this.rows().reduce((sum, row) => sum + (row.amount ?? 0), 0));
  protected readonly pageSlice = computed(() => {
    const total = this.totalCount();
    const idx = this.pageIndex();
    return {
      from: total === 0 ? 0 : idx * this.pageSize + 1,
      to: Math.min(total, idx * this.pageSize + this.rows().length),
      idx,
    };
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('hrRequests.noPermission'), 'hr-request-management-perm-0');
      }
    });

    this.refresh$
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
          return this.api
            .list({
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              requestType: this.toType(this.typeFilter()),
              status: this.toStatus(this.statusFilter()),
              search: this.search(),
              fromUtc,
              toUtc,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (page) => {
          this.rows.set(page.items ?? []);
          this.totalCount.set(page.totalCount ?? 0);
          this.totalPages.set(page.totalPages ?? 0);
        },
        error: (err: unknown) => {
          this.rows.set([]);
          this.totalCount.set(0);
          this.totalPages.set(0);
          this.error.set(resolveHrRequestError(err, this.i18n));
        },
      });

    afterNextRender(() => {
      this.ensureUserThenLoad();
    });
  }

  private buildSummaryQuery(): HrRequestsSummaryQuery {
    const search = this.search().trim();
    const { fromUtc, toUtc } = dateRangeToUtc(this.appliedFromDate(), this.appliedToDate());
    return {
      requestType: this.toType(this.typeFilter()),
      status: this.toStatus(this.statusFilter()),
      search: search || undefined,
      fromUtc,
      toUtc,
    };
  }

  private loadSummary(): void {
    this.api.getSummary(this.buildSummaryQuery()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (s) => this.summary.set(s),
    });
    const loadType = (type: HrRequestType, target: (n: number) => void) => {
      this.api.list({ pageNumber: 1, pageSize: 1, requestType: type }).subscribe({
        next: (p) => target(p.totalCount ?? 0),
      });
    };
    loadType(HR_REQUEST_TYPE.loan, (n) => this.loanCount.set(n));
    loadType(HR_REQUEST_TYPE.mission, (n) => this.missionCount.set(n));
    loadType(HR_REQUEST_TYPE.overtime, (n) => this.overtimeCount.set(n));
    loadType(HR_REQUEST_TYPE.permission, (n) => this.permissionCount.set(n));
  }

  protected hasViewPermission(): boolean {
    return authHasHrRequestView(this.auth);
  }

  protected hasCreatePermission(): boolean {
    return authHasHrRequestCreate(this.auth);
  }

  protected hasEditPermission(): boolean {
    return authHasHrRequestEdit(this.auth);
  }

  protected typeLabel(type: HrRequestType): string {
    return hrRequestTypeLabel(type, this.i18n.lang());
  }

  protected statusLabel(status: HrRequestStatus): string {
    return hrRequestStatusLabel(status, this.i18n.lang());
  }

  protected statusClass(status: HrRequestStatus): string {
    return hrRequestStatusBadgeClass(status);
  }

  protected requestTypeIcon(type: HrRequestType): string {
    return hrRequestTypeIcon(type);
  }

  protected requestTypeCellClass(type: HrRequestType): string {
    return hrRequestTypeCellClass(type);
  }

  protected formatDate(value: string | null): string {
    return formatHrRequestDate(value, this.i18n.lang());
  }

  protected displayName(row: HrRequestListItemDto): string {
    const ar = row.employeeNameAr;
    const en = row.employeeNameEn;
    return this.i18n.lang() === 'en' ? en || ar || row.employeeCode : ar || en || row.employeeCode;
  }

  protected initials(row: HrRequestListItemDto): string {
    const parts = this.displayName(row).split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : this.displayName(row).slice(0, 2);
  }

  protected openCreate(type?: HrRequestType): void {
    if (this.hasCreatePermission()) {
      void this.router.navigate(['/app/hr/requests/new'], { queryParams: type ? { type } : undefined });
    }
  }

  protected openDetails(row: HrRequestListItemDto): void {
    void this.router.navigate(['/app/hr/requests', row.publicId]);
  }

  protected onDraftFromDateChange(value: string): void {
    const next = normalizeFilterDateRange(value, this.draftToDate());
    this.draftFromDate.set(next.from);
    this.draftToDate.set(next.to);
  }

  protected onDraftToDateChange(value: string): void {
    this.draftToDate.set(value);
  }

  protected applyFilters(): void {
    const normalized = normalizeFilterDateRange(this.draftFromDate(), this.draftToDate());
    this.draftFromDate.set(normalized.from);
    this.draftToDate.set(normalized.to);
    this.appliedFromDate.set(this.draftFromDate());
    this.appliedToDate.set(this.draftToDate());
    this.pageIndex.set(0);
    this.refresh();
  }

  protected clearFilters(): void {
    this.search.set('');
    this.typeFilter.set('');
    this.statusFilter.set('');
    this.draftFromDate.set('');
    this.draftToDate.set('');
    this.appliedFromDate.set('');
    this.appliedToDate.set('');
    this.pageIndex.set(0);
    this.refresh();
  }

  protected goPage(index: number): void {
    const max = Math.max(0, this.totalPages() - 1);
    this.pageIndex.set(Math.max(0, Math.min(max, index)));
    this.refresh();
  }

  protected approve(row: HrRequestListItemDto): void {
    this.runAction(row, 'approve');
  }

  protected reject(row: HrRequestListItemDto): void {
    this.runAction(row, 'reject');
  }

  protected cancel(row: HrRequestListItemDto): void {
    this.runAction(row, 'cancel');
  }

  protected canApproveAct(row: HrRequestListItemDto): boolean {
    return authHasHrRequestApproveForType(this.auth, row.requestType) && row.status === HR_REQUEST_STATUS.pendingApproval && !this.busyId();
  }

  protected canCancelAct(row: HrRequestListItemDto): boolean {
    return this.hasEditPermission() && row.status === HR_REQUEST_STATUS.pendingApproval && !this.busyId();
  }

  private ensureUserThenLoad(): void {
    const user = this.auth.user();
    if (user?.permissions?.length) {
      this.refresh();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.refresh(),
      error: () => this.refresh(),
    });
  }

  private refresh(): void {
    if (!this.hasViewPermission()) {
      return;
    }
    this.loadSummary();
    this.refresh$.next();
  }

  private runAction(row: HrRequestListItemDto, action: 'approve' | 'reject' | 'cancel'): void {
    if (action === 'cancel') {
      if (!this.canCancelAct(row)) {
        return;
      }
    } else if (!this.canApproveAct(row)) {
      return;
    }
    this.busyId.set(row.publicId);
    const req = action === 'approve' ? this.api.approve(row.publicId) : action === 'reject' ? this.api.reject(row.publicId) : this.api.cancel(row.publicId);
    req.pipe(finalize(() => this.busyId.set(null)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.refresh(),
      error: (err: unknown) => this.error.set(resolveHrRequestError(err, this.i18n)),
    });
  }

  private toType(value: string): HrRequestType | null {
    const parsed = Number(value);
    return this.requestTypes.includes(parsed as HrRequestType) ? (parsed as HrRequestType) : null;
  }

  private toStatus(value: string): HrRequestStatus | null {
    const parsed = Number(value);
    return this.statuses.includes(parsed as HrRequestStatus) ? (parsed as HrRequestStatus) : null;
  }
}
