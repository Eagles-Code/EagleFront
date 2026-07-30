import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, finalize, switchMap } from 'rxjs/operators';
import { forkJoin, of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import { authHasHrRequestCreate, authHasHrRequestCreateForType } from '../../../core/hr/hr-request-permissions';
import { HrRequestsService } from '../../../core/hr/hr-requests.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import { HR_REQUEST_TYPE, type HrRequestPayload, type HrRequestType } from '../../../core/models/hr-request.model';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { RouterLink } from '@angular/router';
import { hrRequestTypeLabel, resolveHrRequestError } from '../hr-request.util';

@Component({
  selector: 'app-add-edit-hr-request',
  imports: [TranslatePipe, RouterLink],
  templateUrl: './add-edit-hr-request.component.html',
  styleUrls: ['./add-edit-hr-request.component.scss'],
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditHrRequestComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly api = inject(HrRequestsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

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

  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly submitting = signal(false);
  protected readonly savingDraft = signal(false);  protected readonly validationHint = signal<string | null>(null);
  protected readonly touched = signal(false);
  protected readonly editPublicId = signal<string | null>(null);

  protected readonly requestType = signal<HrRequestType>(HR_REQUEST_TYPE.loan);
  protected readonly employeePublicId = signal('');
  protected readonly title = signal('');
  protected readonly reason = signal('');
  protected readonly fromDate = signal('');
  protected readonly toDate = signal('');
  protected readonly fromDateTime = signal('');
  protected readonly toDateTime = signal('');
  protected readonly amount = signal('');
  protected readonly quantity = signal('');
  protected readonly repaymentMonths = signal('');
  protected readonly deductionStartMonth = signal('');
  protected readonly destination = signal('');
  protected readonly missionType = signal('');
  protected readonly estimatedExpenses = signal('');
  protected readonly allowanceRequested = signal(true);
  protected readonly allowanceAmount = signal('');
  protected readonly ticketAmount = signal('');
  protected readonly accommodationAmount = signal('');
  protected readonly requestedDate = signal('');
  protected readonly requestedTime = signal('');
  protected readonly overtimeDate = signal('');
  protected readonly files = signal<File[]>([]);

  protected readonly isEditMode = computed(() => !!this.editPublicId());
  protected readonly loanMonthlyInstallment = computed(() => {
    const amt = Number(this.amount());
    const months = Number(this.repaymentMonths());
    if (!amt || !months || months <= 0) return null;
    return Math.round((amt / months) * 100) / 100;
  });
  protected readonly permissionDuration = computed(() => {
    const end = this.requestedTime();
    if (!end) return null;
    const [h, m] = end.split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    const minutes = Math.max(0, h * 60 + m - 8 * 60);
    return minutes || null;
  });
  protected readonly overtimeHours = computed(() => {
    const minutes = this.diffMinutes(this.fromDateTime(), this.toDateTime());
    return minutes > 0 ? Math.round((minutes / 60) * 100) / 100 : 0;
  });
  protected readonly pageTitle = computed(() => {
    if (this.isEditMode()) {
      return this.i18n.lang() === 'en' ? 'Edit HR request' : 'تعديل طلب موارد بشرية';
    }
    return this.i18n.lang() === 'en' ? `New ${this.typeLabel(this.requestType())}` : `طلب ${this.typeLabel(this.requestType())}`;
  });

  constructor() {
    effect(() => {
      if (!this.hasCreatePermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('hrRequestForm.noPermission'), 'add-edit-hr-request-perm-0');
      }
    });

    afterNextRender(() => this.ensureUserThenLoad());
  }

  protected hasCreatePermission(): boolean {
    return authHasHrRequestCreate(this.auth) && authHasHrRequestCreateForType(this.auth, this.requestType());
  }

  protected hasCreatePermissionForType(type: HrRequestType): boolean {
    return authHasHrRequestCreateForType(this.auth, type);
  }

  protected isBusy(): boolean {
    return this.submitting() || this.savingDraft();
  }

  protected typeLabel(type: HrRequestType): string {
    return hrRequestTypeLabel(type, this.i18n.lang());
  }

  protected employeeLabel(row: EmployeeLookupItemDto): string {
    return this.i18n.lang() === 'en' ? row.displayNameEn || row.displayNameAr : row.displayNameAr || row.displayNameEn;
  }

  protected onRequestTypeChange(value: string): void {
    const parsed = Number(value);
    if (this.requestTypes.includes(parsed as HrRequestType)) {
      this.requestType.set(parsed as HrRequestType);
      this.applyDefaultTitle();
    }
  }

  protected isLoan(): boolean {
    return this.requestType() === HR_REQUEST_TYPE.loan;
  }

  protected isMission(): boolean {
    return this.requestType() === HR_REQUEST_TYPE.mission;
  }

  protected isPermission(): boolean {
    return this.requestType() === HR_REQUEST_TYPE.permission;
  }

  protected isOvertime(): boolean {
    return this.requestType() === HR_REQUEST_TYPE.overtime;
  }

  protected t(ar: string, en: string): string {
    return this.i18n.lang() === 'en' ? en : ar;
  }

  protected onFilesSelected(list: FileList | null): void {
    this.files.set(list ? Array.from(list) : []);
  }

  protected removeFile(index: number): void {
    this.files.update((items) => items.filter((_, i) => i !== index));
  }

  protected formatMinutes(minutes: number | null): string {
    if (!minutes) {
      return this.t('غير محسوبة', 'Not calculated');
    }
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return this.t(`${h} ساعة و ${m} دقيقة`, `${h}h ${m}m`);
  }

  protected canSaveDraft(): boolean {
    return this.hasCreatePermission() && !!this.employeePublicId().trim() && !this.isBusy() && !this.isEditMode();
  }

  protected canSubmit(): boolean {
    if (!this.hasCreatePermission() || !this.employeePublicId().trim() || this.isBusy() || this.isEditMode()) {
      return false;
    }
    if (this.isLoan()) {
      return !!this.amount() && !!this.repaymentMonths() && !!this.deductionStartMonth() && !!this.reason().trim();
    }
    if (this.isMission()) {
      return !!this.destination().trim() && !!this.fromDate() && !!this.toDate() && !!this.reason().trim();
    }
    if (this.isPermission()) {
      return !!this.requestedDate() && !!this.requestedTime() && !!this.reason().trim();
    }
    if (this.isOvertime()) {
      return !!this.overtimeDate() && !!this.fromDateTime() && !!this.toDateTime() && this.overtimeHours() > 0 && !!this.reason().trim();
    }
    return !!this.reason().trim();
  }

  protected saveDraft(): void {
    this.touched.set(true);
    this.validationHint.set(null);
    if (!this.canSaveDraft()) {
      this.validationHint.set(this.resolveValidationMessage());
      return;
    }
    this.persist(true);
  }

  protected submit(): void {
    this.touched.set(true);
    this.validationHint.set(null);
    if (!this.canSubmit()) {
      this.validationHint.set(this.resolveValidationMessage());
      return;
    }
    this.persist(false);
  }

  private persist(asDraft: boolean): void {
    if (asDraft) {
      this.savingDraft.set(true);
    } else {
      this.submitting.set(true);
    }    this.api
      .create({
        requestType: this.requestType(),
        employeePublicId: this.employeePublicId(),
        title: this.title(),
        reason: this.reason(),
        fromDate: this.resolveFromDate(),
        toDate: this.resolveToDate(),
        fromDateTime: this.resolveFromDateTime(),
        toDateTime: this.resolveToDateTime(),
        amount: this.toNumber(this.amount()),
        quantity: this.resolveQuantity(),
        repaymentMonths: this.toNumber(this.repaymentMonths()),
        deductionStartMonth: this.deductionStartMonth() || null,
        payloadJson: JSON.stringify(this.buildPayload()),
        saveAsDraft: asDraft,
      })
      .pipe(
        switchMap((publicId) => {
          const uploads = this.files().map((file) => this.api.uploadAttachment(publicId, file, file.name).pipe(catchError(() => of(null))));
          return uploads.length ? forkJoin(uploads).pipe(switchMap(() => of(publicId))) : of(publicId);
        }),
        finalize(() => {
          this.submitting.set(false);
          this.savingDraft.set(false);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (publicId) => void this.router.navigate(['/app/hr/requests', publicId]),
        error: (err: unknown) => this.error.set(resolveHrRequestError(err, this.i18n)),
      });
  }

  private resolveValidationMessage(): string {
    if (!this.employeePublicId().trim()) {
      return this.i18n.translate('hrRequestForm.validationEmployee');
    }
    return this.i18n.translate('hrRequestForm.validationRequired');
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/hr/requests');
  }

  private ensureUserThenLoad(): void {
    const load = () => this.bootstrap();
    const user = this.auth.user();
    if (user?.permissions?.length) {
      load();
      return;
    }
    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: load, error: load });
  }

  private bootstrap(): void {
    this.editPublicId.set(this.route.snapshot.paramMap.get('publicId'));
    this.applyTypeFromQuery();
    this.applyDefaultTitle();
    const branchPublicId = this.auth.getSessionBranchPublicId();
    if (!branchPublicId) {
      this.loading.set(false);
      this.error.set(this.i18n.lang() === 'en' ? 'Please sign in with a branch selected.' : 'اختر فرع عند تسجيل الدخول أولاً.');
      return;
    }
    this.loading.set(true);
    this.employeesApi
      .lookup(branchPublicId)
      .pipe(catchError(() => of([])), finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe((employees) => {
        this.employees.set(employees);
        if (!this.employeePublicId() && employees.length === 1) {
          this.employeePublicId.set(employees[0].publicId);
        }
      });
  }

  private applyTypeFromQuery(): void {
    const raw = this.route.snapshot.queryParamMap.get('type');
    const map: Record<string, HrRequestType> = {
      loan: HR_REQUEST_TYPE.loan,
      mission: HR_REQUEST_TYPE.mission,
      out: HR_REQUEST_TYPE.mission,
      overtime: HR_REQUEST_TYPE.overtime,
      permission: HR_REQUEST_TYPE.permission,
      early: HR_REQUEST_TYPE.permission,
    };
    if (!raw) {
      return;
    }
    const parsed = Number(raw);
    if (this.requestTypes.includes(parsed as HrRequestType)) {
      this.requestType.set(parsed as HrRequestType);
      return;
    }
    const mapped = map[raw.trim().toLowerCase()];
    if (mapped) {
      this.requestType.set(mapped);
    }
  }

  private applyDefaultTitle(): void {
    if (this.title().trim()) {
      return;
    }
    this.title.set(this.typeLabel(this.requestType()));
  }

  private resolveFromDate(): string | null {
    if (this.isMission()) return this.fromDate() || null;
    if (this.isPermission()) return this.requestedDate() || null;
    if (this.isOvertime()) return this.overtimeDate() || null;
    return null;
  }

  private resolveToDate(): string | null {
    if (this.isMission()) return this.toDate() || null;
    if (this.isPermission()) return this.requestedDate() || null;
    if (this.isOvertime()) return this.overtimeDate() || null;
    return null;
  }

  private resolveFromDateTime(): string | null {
    if (this.isOvertime() && this.overtimeDate() && this.fromDateTime()) {
      return `${this.overtimeDate()}T${this.fromDateTime()}:00`;
    }
    if (this.isPermission() && this.requestedDate()) {
      return `${this.requestedDate()}T08:00:00`;
    }
    return null;
  }

  private resolveToDateTime(): string | null {
    if (this.isOvertime() && this.overtimeDate() && this.toDateTime()) {
      return `${this.overtimeDate()}T${this.toDateTime()}:00`;
    }
    if (this.isPermission() && this.requestedDate() && this.requestedTime()) {
      return `${this.requestedDate()}T${this.requestedTime()}:00`;
    }
    return null;
  }

  private resolveQuantity(): number | null {
    if (this.isOvertime()) {
      return this.overtimeHours();
    }
    if (this.isPermission()) {
      return this.permissionDuration();
    }
    return this.toNumber(this.quantity());
  }

  private buildPayload(): HrRequestPayload {
    return {
      destination: this.destination() || null,
      purpose: this.reason() || null,
      missionType: this.missionType() || null,
      estimatedExpenses: this.toNumber(this.estimatedExpenses()),
      allowanceRequested: this.allowanceRequested(),
      allowanceAmount: this.toNumber(this.allowanceAmount()),
      ticketAmount: this.toNumber(this.ticketAmount()),
      accommodationAmount: this.toNumber(this.accommodationAmount()),
      requestedDate: this.requestedDate() || null,
      requestedTime: this.requestedTime() || null,
      estimatedDurationMinutes: this.permissionDuration(),
      overtimeDate: this.overtimeDate() || null,
    };
  }

  private diffMinutes(from: string, to: string): number {
    if (!from || !to) return 0;
    const [fh, fm] = from.split(':').map(Number);
    const [th, tm] = to.split(':').map(Number);
    if (![fh, fm, th, tm].every(Number.isFinite)) return 0;
    return Math.max(0, th * 60 + tm - (fh * 60 + fm));
  }

  private toNumber(value: string): number | null {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
