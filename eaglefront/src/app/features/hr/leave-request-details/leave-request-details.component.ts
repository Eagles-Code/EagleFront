import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { LEAVE_REQUEST_PENDING, type LeaveRequestAttachmentDto, type LeaveRequestDetailDto } from '../../../core/models/leave-request.model';
import { LEAVE_REQUEST_PERMISSIONS, authHasLeaveRequestPermission } from '../../../core/hr/leave-request-permissions';
import { LeaveRequestsService } from '../../../core/hr/leave-requests.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  formatLeaveRequestDate,
  formatLeaveRequestDateTime,
  formatLeaveRequestFileSize,
  leaveRequestStatusBadgeClass,
  leaveRequestStatusLabelKey,
  resolveLeaveRequestError,
} from '../leave-request.util';

@Component({
  selector: 'app-leave-request-details',
  imports: [TranslatePipe],
  templateUrl: './leave-request-details.component.html',
  styleUrl: './leave-request-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveRequestDetailsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(LeaveRequestsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly downloadBusyId = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<LeaveRequestDetailDto | null>(null);
  protected readonly attachments = signal<LeaveRequestAttachmentDto[]>([]);

  protected readonly formatDate = formatLeaveRequestDate;
  protected readonly formatDateTime = formatLeaveRequestDateTime;
  protected readonly formatFileSize = formatLeaveRequestFileSize;
  protected readonly statusLabelKey = leaveRequestStatusLabelKey;
  protected readonly statusBadgeClass = leaveRequestStatusBadgeClass;

  protected readonly displayName = computed(() => {
    const d = this.detail();
    if (!d) {
      return '';
    }
    return this.i18n.lang() === 'en' ? d.employeeNameEn || d.employeeNameAr : d.employeeNameAr || d.employeeNameEn;
  });

  protected readonly initials = computed(() => {
    const parts = this.displayName().split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : this.displayName().slice(0, 2);
  });

  constructor() {
    afterNextRender(() => this.ensureUserThenLoad());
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

  protected canAct(): boolean {
    return this.hasEditPermission() && this.detail()?.status === LEAVE_REQUEST_PENDING && !this.actionBusy();
  }

  protected leaveTypeLabel(d: LeaveRequestDetailDto): string {
    return this.i18n.lang() === 'en' ? d.leaveTypeNameEn || d.leaveTypeNameAr : d.leaveTypeNameAr || d.leaveTypeNameEn;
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
    window.print();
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
      this.load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.load(),
      error: () => this.load(),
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
    forkJoin({
      detail: this.api.getByPublicId(publicId),
      attachments: this.api.listAttachments(publicId),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, attachments }) => {
          this.detail.set(detail);
          this.attachments.set(attachments);
        },
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  private runAction(action: 'approve' | 'reject' | 'cancel'): void {
    const d = this.detail();
    if (!d || !this.canAct()) {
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
