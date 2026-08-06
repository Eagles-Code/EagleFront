import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Observable, of } from 'rxjs';
import { catchError, finalize, map, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import {
  clearFormValidationReveal,
  revealFormValidationErrors,
} from '../../../core/forms/reveal-form-validation.util';
import {
  ATTENDANCE_PERMISSIONS,
  authHasAttendancePermission,
} from '../../../core/hr/attendance-permissions';
import { normalizeDateOnlyField } from '../../../core/hr/attendance-dto-normalize';
import { AttendanceRecordsService } from '../../../core/hr/attendance-records.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import {
  ATTENDANCE_ABSENT,
  ATTENDANCE_PRESENT,
  type AttendanceStatus,
} from '../../../core/models/attendance.model';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import {
  datetimeLocalToApiDateTime,
  defaultAttendanceListDateRange,
  resolveAttendanceFormError,
  toDateInputValue,
  toDatetimeLocalValue,
} from '../attendance.util';

@Component({
  selector: 'app-add-edit-attendance',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-attendance.component.html',
  styleUrls: ['./add-edit-attendance.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditAttendanceComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(AttendanceRecordsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly branchLookup = inject(BranchLookupService);

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    employeePublicId: ['', Validators.required],
    workDate: [toDateInputValue(new Date()), Validators.required],
    checkInAt: [''],
    checkOutAt: [''],
    status: [ATTENDANCE_PRESENT as AttendanceStatus, Validators.required],
    overtimeHours: [''],
    notes: [''],
  });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'attendanceForm.pageTitleCreate' : 'attendanceForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'attendanceForm.pageSubtitleCreate' : 'attendanceForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'attendanceForm.breadcrumbCreate' : 'attendanceForm.breadcrumbEdit',
  );

  protected readonly showTimeFields = computed(() => {
    const status = Number(this.form.controls.status.value) as AttendanceStatus;
    return status !== ATTENDANCE_ABSENT;
  });

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('attendanceForm.noPermission'), 'add-edit-attendance-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    const statusParam = this.route.snapshot.queryParamMap.get('status');
    if (statusParam && isNew) {
      const n = Number(statusParam);
      if (n >= 1 && n <= 6) {
        this.form.controls.status.setValue(n as AttendanceStatus);
      }
    }

    const branchParam = this.route.snapshot.queryParamMap.get('branch')?.trim();
    if (branchParam) {
      this.form.controls.branchPublicId.setValue(branchParam, { emitEvent: false });
    }

    const workDateParam = normalizeDateOnlyField(
      this.route.snapshot.queryParamMap.get('workDate') ?? '',
    );
    if (workDateParam && isNew) {
      this.form.controls.workDate.setValue(workDateParam);
    }

    this.form.controls.branchPublicId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((branchId) => this.loadEmployees(branchId));

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.loadCatalogsAndMaybeDetail();
  }

  protected canAccessPage(): boolean {
    if (this.isCreate()) {
      return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.create);
    }
    return authHasAttendancePermission(this.auth, ATTENDANCE_PERMISSIONS.edit);
  }

  protected hasSavePermission(): boolean {
    return this.canAccessPage();
  }

  protected employeeLabel(e: EmployeeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? e.displayNameEn : e.displayNameAr;
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/hr/attendance');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    clearFormValidationReveal(this.showFieldErrors);
    const v = this.form.getRawValue();
    const overtimeRaw = v.overtimeHours.trim();
    const overtimeHours = overtimeRaw ? Number(overtimeRaw) : null;
    const payload = {
      employeePublicId: v.employeePublicId,
      workDate: v.workDate,
      checkInAt: this.showTimeFields() ? datetimeLocalToApiDateTime(v.checkInAt) : null,
      checkOutAt: this.showTimeFields() ? datetimeLocalToApiDateTime(v.checkOutAt) : null,
      status: Number(v.status) as AttendanceStatus,
      overtimeHours: Number.isFinite(overtimeHours as number) ? overtimeHours : null,
      notes: v.notes.trim() || null,
    };

    this.saving.set(true);    const onSuccess = () => {
      this.success.set(this.i18n.translate('attendanceForm.saveSuccess'));
      const branch = v.branchPublicId.trim();
      const listRange = defaultAttendanceListDateRange();
      setTimeout(
        () =>
          void this.router.navigate(['/app/hr/attendance'], {
            queryParams: branch
              ? {
                  branch,
                  from: listRange.from,
                  to: listRange.to,
                }
              : undefined,
          }),
        600,
      );
    };
    const onError = (err: unknown) => this.error.set(resolveAttendanceFormError(err, this.i18n));

    this.ensureNoDuplicate(v.branchPublicId, payload.employeePublicId, payload.workDate)
      .pipe(
        switchMap((canSave) => {
          if (!canSave) {
            return EMPTY;
          }
          return this.isCreate() ? this.api.create(payload) : this.api.update(this.publicId()!, payload);
        }),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({ next: onSuccess, error: onError });
  }

  private ensureNoDuplicate(
    branchPublicId: string,
    employeePublicId: string,
    workDate: string,
  ): Observable<boolean> {
    const branchId = branchPublicId.trim();
    const employeeKey = this.publicIdKey(employeePublicId);
    if (!branchId || !employeeKey || !workDate.trim()) {
      return of(true);
    }
    const currentKey = this.publicIdKey(this.publicId());
    return this.api.fetchAllInRange(branchId, workDate, workDate).pipe(
      map((rows) => {
        const duplicate = rows.some((row) => {
          const rowEmployeeKey = this.publicIdKey(row.employeePublicId);
          const rowKey = this.publicIdKey(row.publicId);
          return rowEmployeeKey === employeeKey && (!currentKey || rowKey !== currentKey);
        });
        if (duplicate) {
          this.error.set(this.i18n.translate('attendanceForm.errorDuplicateWorkDate'));
        }
        return !duplicate;
      }),
      catchError(() => of(true)),
    );
  }

  private publicIdKey(value: string | null | undefined): string {
    return value?.trim().toLowerCase() ?? '';
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);
    this.branchLookup
      .getLookup()
      .pipe(
        catchError(() => of([] as BranchLookupItem[])),
        finalize(() => this.catalogLoading.set(false)),
      )
      .subscribe((items) => {
        this.branches.set(items);
        if (items.length === 1 && this.isCreate()) {
          this.form.controls.branchPublicId.setValue(items[0].publicId);
        }
        const branchId = this.form.controls.branchPublicId.value;
        if (branchId) {
          this.loadEmployees(branchId);
        }
        if (!this.isCreate() && this.publicId()) {
          this.loadDetail(this.publicId()!);
        }
      });
  }

  private loadDetail(publicId: string): void {
    this.detailLoading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(
        switchMap((d) =>
          this.employeesApi.getByPublicId(d.employeePublicId).pipe(
            map((emp) => ({ d, branchPublicId: emp.branchPublicId })),
            catchError(() => of({ d, branchPublicId: this.form.controls.branchPublicId.value })),
          ),
        ),
        switchMap(({ d, branchPublicId }) => {
          const branchId = branchPublicId?.trim() ?? '';
          if (!branchId) {
            return of({ d, branchId: '', employees: [] as EmployeeLookupItemDto[] });
          }
          return this.employeesApi.lookup(branchId).pipe(
            map((employees) => ({ d, branchId, employees })),
            catchError(() => of({ d, branchId, employees: [] as EmployeeLookupItemDto[] })),
          );
        }),
        finalize(() => this.detailLoading.set(false)),
      )
      .subscribe({
        next: ({ d, branchId, employees }) => {
          if (branchId) {
            this.form.controls.branchPublicId.setValue(branchId, { emitEvent: false });
            this.employees.set(employees);
          }
          this.form.patchValue({
            employeePublicId: d.employeePublicId,
            workDate: normalizeDateOnlyField(d.workDate),
            checkInAt: toDatetimeLocalValue(d.checkInAt),
            checkOutAt: toDatetimeLocalValue(d.checkOutAt),
            status: d.status,
            overtimeHours: d.overtimeHours != null ? String(d.overtimeHours) : '',
            notes: d.notes ?? '',
          });
        },
        error: (err: unknown) => this.error.set(resolveAttendanceFormError(err, this.i18n)),
      });
  }

  private loadEmployees(branchPublicId: string): void {
    if (!branchPublicId.trim()) {
      this.employees.set([]);
      return;
    }
    this.employeesApi
      .lookup(branchPublicId)
      .pipe(catchError(() => of([] as EmployeeLookupItemDto[])))
      .subscribe((items) => this.employees.set(items));
  }
}
