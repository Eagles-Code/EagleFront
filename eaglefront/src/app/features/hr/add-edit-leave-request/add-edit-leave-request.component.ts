import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import { LEAVE_REQUEST_PERMISSIONS, authHasLeaveRequestPermission } from '../../../core/hr/leave-request-permissions';
import { LeaveRequestsService } from '../../../core/hr/leave-requests.service';
import { LeaveTypesService } from '../../../core/hr/leave-types.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import type { LeaveRequestBalanceSummaryDto } from '../../../core/models/leave-request.model';
import type { LeaveTypeLookupItemDto } from '../../../core/models/leave-type.model';
import { calculateInclusiveDays, resolveLeaveRequestError } from '../leave-request.util';

@Component({
  selector: 'app-add-edit-leave-request',
  imports: [TranslatePipe],
  templateUrl: './add-edit-leave-request.component.html',
  styleUrls: ['./add-edit-leave-request.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditLeaveRequestComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly leaveTypesApi = inject(LeaveTypesService);
  private readonly api = inject(LeaveRequestsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly employeePublicId = signal('');
  protected readonly leaveTypePublicId = signal('');
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');
  protected readonly reason = signal('');
  protected readonly files = signal<File[]>([]);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly leaveTypes = signal<LeaveTypeLookupItemDto[]>([]);
  protected readonly balance = signal<LeaveRequestBalanceSummaryDto | null>(null);
  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);  protected readonly branchPublicId = signal<string | null>(null);

  protected readonly requestedDays = computed(() => calculateInclusiveDays(this.fromDate(), this.toDate()));

  constructor() {
    effect(() => {
      if (!this.hasCreatePermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('leaveRequests.noCreatePermission'), 'add-edit-leave-request-perm-0');
      }
    });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasCreatePermission(): boolean {
    return authHasLeaveRequestPermission(this.auth, LEAVE_REQUEST_PERMISSIONS.create);
  }

  protected employeeLabel(row: EmployeeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? row.displayNameEn || row.displayNameAr : row.displayNameAr || row.displayNameEn;
  }

  protected leaveTypeLabel(row: LeaveTypeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
  }

  protected onEmployeeChange(value: string): void {
    this.employeePublicId.set(value);
    this.refreshBalance();
  }

  protected onLeaveTypeChange(value: string): void {
    this.leaveTypePublicId.set(value);
    this.refreshBalance();
  }

  protected onDateChange(kind: 'from' | 'to', value: string): void {
    if (kind === 'from') {
      this.fromDate.set(value);
    } else {
      this.toDate.set(value);
    }
    this.refreshBalance();
  }

  protected onFilesSelected(list: FileList | null): void {
    this.files.set(list ? Array.from(list) : []);
  }

  protected removeFile(index: number): void {
    this.files.update((items) => items.filter((_, i) => i !== index));
  }

  protected submit(): void {
    if (!this.canSubmit()) {
      return;
    }
    this.submitting.set(true);    this.api
      .create({
        employeePublicId: this.employeePublicId(),
        leaveTypePublicId: this.leaveTypePublicId(),
        fromDate: this.fromDate(),
        toDate: this.toDate(),
        requestedDays: this.requestedDays(),
        reason: this.reason() || null,
      })
      .pipe(
        switchMap((publicId) => {
          const uploads = this.files().map((file) =>
            this.api.uploadAttachment(publicId, file, file.name).pipe(catchError(() => of(null))),
          );
          if (uploads.length === 0) {
            return of(publicId);
          }
          return forkJoin(uploads).pipe(switchMap(() => of(publicId)));
        }),
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (publicId) => void this.router.navigate(['/app/hr/leave-requests', publicId]),
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/hr/leave-requests');
  }

  protected canSubmit(): boolean {
    return (
      this.hasCreatePermission() &&
      !!this.employeePublicId() &&
      !!this.leaveTypePublicId() &&
      !!this.fromDate() &&
      !!this.toDate() &&
      this.requestedDays() > 0 &&
      !this.submitting()
    );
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
      this.loading.set(false);
      this.error.set(this.i18n.translate('leaveRequests.errorBranchRequired'));
      return;
    }
    this.loading.set(true);
    forkJoin({
      employees: this.employeesApi.lookup(branchPublicId).pipe(catchError(() => of([]))),
      leaveTypes: this.leaveTypesApi.lookup().pipe(catchError(() => of([]))),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ employees, leaveTypes }) => {
          this.employees.set(employees);
          this.leaveTypes.set(leaveTypes);
        },
        error: (err: unknown) => this.error.set(resolveLeaveRequestError(err, this.i18n)),
      });
  }

  private refreshBalance(): void {
    const employeePublicId = this.employeePublicId();
    const leaveTypePublicId = this.leaveTypePublicId();
    if (!employeePublicId || !leaveTypePublicId) {
      this.balance.set(null);
      return;
    }
    const requestedDays = Math.max(0, this.requestedDays());
    this.api
      .getBalanceSummary(employeePublicId, leaveTypePublicId, requestedDays)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (balance) => this.balance.set(balance),
        error: () => this.balance.set(null),
      });
  }
}
