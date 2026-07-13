import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import { LeaveTypesService } from '../../../core/hr/leave-types.service';
import {
  LEAVE_REQUEST_APPROVED,
  LEAVE_REQUEST_PENDING,
  type LeaveRequestAttachmentDto,
  type LeaveRequestDetailDto,
} from '../../../core/models/leave-request.model';
import type { EmployeeDetailDto } from '../../../core/models/employee.model';
import type { LeaveTypeLookupItemDto } from '../../../core/models/leave-type.model';
import { LEAVE_REQUEST_PERMISSIONS, authHasLeaveRequestPermission } from '../../../core/hr/leave-request-permissions';
import { authHasModuleApprovePermission } from '../../../core/permissions/document-action-permissions';
import { mapDocumentDetailToDocument } from '../../../core/print-export/mappers/document-detail.mapper';
import { PrintExportToolbarComponent } from '../../../core/print-export/components/print-export-toolbar/print-export-toolbar.component';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { BaseReportComponent } from '../../../core/reporting/base-report.component';
import { LeaveRequestsService } from '../../../core/hr/leave-requests.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  formatLeaveRequestDate,
  formatLeaveRequestDateTime,
  formatLeaveRequestFileSize,
  leaveRequestStatusBadgeClass,
  leaveRequestStatusLabelKey,
  resolveLeaveRequestError,
} from '../leave-request.util';
import { AppButtonComponent } from '../../../shared/components';
import { AppDetailsPageComponent } from '../../../shared/components';
import { AppStatusBadgeComponent } from '../../../shared/components';

@Component({
  selector: 'app-leave-request-details',
  imports: [
    TranslatePipe,
    PrintExportToolbarComponent,
    AppDetailsPageComponent,
    AppButtonComponent,
    AppStatusBadgeComponent,
  ],
  templateUrl: './leave-request-details.component.html',
  styleUrl: './leave-request-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveRequestDetailsComponent extends BaseReportComponent {
  private readonly auth = inject(AuthService);
  private readonly api = inject(LeaveRequestsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly leaveTypesApi = inject(LeaveTypesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected override readonly resourceCode = 'hr.leave-request';

  protected override get reportFileName(): string {
    const d = this.detail();
    return d ? `leave-request-${d.publicId.slice(0, 8)}` : 'leave-request';
  }

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly downloadBusyId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<LeaveRequestDetailDto | null>(null);
  protected readonly employeeDetail = signal<EmployeeDetailDto | null>(null);
  protected readonly leaveTypes = signal<LeaveTypeLookupItemDto[]>([]);
  protected readonly attachments = signal<LeaveRequestAttachmentDto[]>([]);

  protected readonly formatDate = formatLeaveRequestDate;
  protected readonly formatDateTime = formatLeaveRequestDateTime;
  protected readonly formatFileSize = formatLeaveRequestFileSize;
  protected readonly statusLabelKey = leaveRequestStatusLabelKey;
  protected readonly statusBadgeClass = leaveRequestStatusBadgeClass;
  protected readonly LEAVE_REQUEST_APPROVED = LEAVE_REQUEST_APPROVED;

  protected readonly pageTitle = computed(() => {
    const d = this.detail();
    return d
      ? `${this.i18n.translate('leaveRequestDetails.pageTitle')} #${d.publicId.slice(0, 8)}`
      : this.i18n.translate('leaveRequestDetails.pageTitle');
  });

  protected readonly pageDescription = computed(() => this.displayName() || null);

  protected readonly displayName = computed(() => {
    const d = this.detail();
    if (!d) {
      return '';
    }
    const employee = this.employeeDetail();
    const employeeNameAr = employee ? `${employee.firstNameAr} ${employee.lastNameAr}`.trim() : '';
    const employeeNameEn = employee ? `${employee.firstNameEn} ${employee.lastNameEn}`.trim() : '';
    const ar = d.employeeNameAr || employeeNameAr;
    const en = d.employeeNameEn || employeeNameEn;
    return this.i18n.lang() === 'en' ? en || ar || d.employeeCode : ar || en || d.employeeCode;
  });

  protected readonly initials = computed(() => {
    const parts = this.displayName().split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : this.displayName().slice(0, 2);
  });

  constructor() {
    super();
    afterNextRender(() => {
      this.ensureDefaultTemplate();
      this.ensureUserThenLoad();
    });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasLeaveRequestPermission(this.auth, LEAVE_REQUEST_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return authHasLeaveRequestPermission(this.auth, LEAVE_REQUEST_PERMISSIONS.edit);
  }

  protected hasDeletePermission(): boolean {
    return authHasLeaveRequestPermission(this.auth, LEAVE_REQUEST_PERMISSIONS.delete);
  }

  protected statusSeverity(className: string): 'success' | 'info' | 'warn' | 'danger' | 'secondary' {
    if (className.includes('approved') || className.includes('active') || className.includes('complete')) return 'success';
    if (className.includes('pending') || className.includes('draft')) return 'warn';
    if (className.includes('reject') || className.includes('cancel')) return 'danger';
    return 'secondary';
  }

  protected canApproveAct(): boolean {
    return authHasModuleApprovePermission(this.auth, 'hr.leave-request') && this.detail()?.status === LEAVE_REQUEST_PENDING && !this.actionBusy();
  }

  protected canCancelAct(): boolean {
    return this.hasEditPermission() && this.detail()?.status === LEAVE_REQUEST_PENDING && !this.actionBusy();
  }

  protected leaveTypeLabel(d: LeaveRequestDetailDto): string {
    const lookup = this.leaveTypes().find((leaveType) => leaveType.publicId === d.leaveTypePublicId);
    const ar = d.leaveTypeNameAr || lookup?.nameAr || '';
    const en = d.leaveTypeNameEn || lookup?.nameEn || '';
    return this.i18n.lang() === 'en' ? en || ar || '—' : ar || en || '—';
  }

  protected departmentJobLabel(d: LeaveRequestDetailDto): string {
    const dept = this.i18n.lang() === 'en' ? d.departmentNameEn : d.departmentNameAr;
    const job = this.i18n.lang() === 'en' ? d.jobTitleNameEn : d.jobTitleNameAr;
    return [job, dept].filter(Boolean).join(' | ') || '—';
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/hr/leave-requests');
  }

  protected print(): void {
    if (!this.detail()) {
      return;
    }
    super.printReport();
  }

  protected override exportPdf(): void {
    if (!this.detail()) {
      return;
    }
    super.exportPdf();
  }

  protected override exportExcel(): void {
    if (!this.detail()) {
      return;
    }
    super.exportExcel();
  }

  protected override exportCsv(): void {
    if (!this.detail()) {
      return;
    }
    super.exportCsv();
  }

  protected override buildPrintDocument(): PrintDocumentRequest {
    const d = this.detail()!;
    return mapDocumentDetailToDocument({
      title: this.i18n.translate('leaveRequestDetails.pageTitle'),
      subtitle: this.displayName(),
      fields: [
        { label: this.i18n.translate('leaveRequestDetails.employeeCode'), value: d.employeeCode },
        { label: this.i18n.translate('leaveRequests.colLeaveType'), value: this.leaveTypeLabel(d) },
        { label: this.i18n.translate('leaveRequests.colDays'), value: String(d.requestedDays) },
        { label: this.i18n.translate('leaveRequests.fromDate'), value: formatLeaveRequestDate(d.fromDate, this.i18n.lang()) },
        { label: this.i18n.translate('leaveRequests.toDate'), value: formatLeaveRequestDate(d.toDate, this.i18n.lang()) },
        { label: this.i18n.translate('leaveRequests.colStatus'), value: this.i18n.translate(this.statusLabelKey(d.status)) },
        { label: this.i18n.translate('leaveRequestDetails.extraDetails'), value: d.reason || this.i18n.translate('leaveRequestDetails.noReason') },
      ],
      locale: this.i18n.lang(),
    });
  }

  protected approve(): void {
    this.runAction('approve');
  }

  protected reject(): void {
    this.runAction('reject');
  }

  protected cancel(): void {
    this.runAction('cancel');
  }

  protected canSyncAttendance(): boolean {
    return (
      authHasModuleApprovePermission(this.auth, 'hr.leave-request') &&
      this.detail()?.status === LEAVE_REQUEST_APPROVED &&
      !this.actionBusy()
    );
  }

  protected syncAttendance(): void {
    const d = this.detail();
    if (!d || !this.canSyncAttendance()) {
      return;
    }
    this.actionBusy.set(true);
    this.error.set(null);
    this.api
      .syncAttendance(d.publicId)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  protected download(att: LeaveRequestAttachmentDto): void {
    const d = this.detail();
    if (!d) {
      return;
    }
    this.downloadBusyId.set(att.publicId);
    this.api
      .downloadAttachment(d.publicId, att.publicId)
      .pipe(finalize(() => this.downloadBusyId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = att.fileName;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  protected deleteAttachment(att: LeaveRequestAttachmentDto): void {
    const d = this.detail();
    if (!d || !this.hasDeletePermission()) {
      return;
    }
    this.downloadBusyId.set(att.publicId);
    this.api
      .deleteAttachment(d.publicId, att.publicId)
      .pipe(finalize(() => this.downloadBusyId.set(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  private ensureUserThenLoad(): void {
    const u = this.auth.user();
    if (u?.permissions?.length) {
      this.loadLeaveTypes();
      this.load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.loadLeaveTypes();
        this.load();
      },
      error: () => {
        this.loadLeaveTypes();
        this.load();
      },
    });
  }

  private load(): void {
    const publicId = this.route.snapshot.paramMap.get('publicId');
    if (!publicId || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          this.detail.set(detail);
          if (!detail.employeeNameAr && !detail.employeeNameEn) {
            this.loadEmployee(detail.employeePublicId);
          } else {
            this.employeeDetail.set(null);
          }
          if (detail.attachmentCount > 0) {
            this.loadAttachments(detail.publicId);
          } else {
            this.attachments.set([]);
          }
        },
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  private loadAttachments(publicId: string): void {
    this.api
      .listAttachments(publicId)
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((attachments) => this.attachments.set(attachments));
  }

  private loadEmployee(publicId: string): void {
    this.employeesApi
      .getByPublicId(publicId)
      .pipe(catchError(() => of(null)), takeUntilDestroyed(this.destroyRef))
      .subscribe((employee) => this.employeeDetail.set(employee));
  }

  private loadLeaveTypes(): void {
    this.leaveTypesApi
      .lookup()
      .pipe(catchError(() => of([])), takeUntilDestroyed(this.destroyRef))
      .subscribe((leaveTypes) => this.leaveTypes.set(leaveTypes));
  }

  private runAction(action: 'approve' | 'reject' | 'cancel'): void {
    const d = this.detail();
    if (!d) {
      return;
    }
    if (action === 'cancel') {
      if (!this.canCancelAct()) {
        return;
      }
    } else if (!this.canApproveAct()) {
      return;
    }
    this.actionBusy.set(true);
    const req = action === 'approve' ? this.api.approve(d.publicId) : action === 'reject' ? this.api.reject(d.publicId) : this.api.cancel(d.publicId);
    req.pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.load(),
      error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
    });
  }
}
