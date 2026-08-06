import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import {
  LEAVE_TYPE_PERMISSIONS,
  authHasLeaveTypePermission,
} from '../../../core/hr/leave-type-permissions';
import { LeaveTypesService } from '../../../core/hr/leave-types.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { LeaveTypeDetailDto } from '../../../core/models/leave-type.model';
import { resolveLeaveTypeFormError } from '../leave-type.util';

@Component({
  selector: 'app-add-edit-leave-type',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-leave-type.component.html',
  styleUrls: ['./add-edit-leave-type.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditLeaveTypeComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly leaveTypesApi = inject(LeaveTypesService);

  protected readonly lang = this.i18n.lang;

  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    annualBalanceDays: [21, [Validators.required, Validators.min(0), Validators.max(365)]],
    isPaid: [true],
    isActive: [true],
    description: [''],
    allowBalanceCarryover: [false],
  });
  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'leaveTypeForm.pageTitleCreate' : 'leaveTypeForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'leaveTypeForm.pageSubtitleCreate' : 'leaveTypeForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'leaveTypeForm.breadcrumbCreate' : 'leaveTypeForm.breadcrumbEdit',
  );

  protected readonly summaryName = computed(() => {
    const name = this.formValue().nameAr?.trim() ?? '';
    return name || this.i18n.translate('leaveTypeForm.summaryNameEmpty');
  });

  protected readonly summaryBalance = computed(() => {
    const value = Number(this.formValue().annualBalanceDays || 0);
    return this.i18n.translate('leaveTypeForm.summaryBalance', { count: value });
  });

  protected readonly summaryPayment = computed(() =>
    this.formValue().isPaid
      ? this.i18n.translate('leaveTypeForm.paid')
      : this.i18n.translate('leaveTypeForm.unpaid'),
  );

  protected readonly summaryCarryover = computed(() =>
    this.formValue().allowBalanceCarryover
      ? this.i18n.translate('leaveTypeForm.carryoverOn')
      : this.i18n.translate('leaveTypeForm.carryoverOff'),
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('leaveTypeForm.noPermission'), 'add-edit-leave-type-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
      this.form.controls.code.disable({ emitEvent: false });
    }

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    if (!this.isCreate() && this.publicId() && this.canAccessPage()) {
      this.loadDetail(this.publicId()!);
    }
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.create)
      : authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.create)
      : authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.view);
  }

  protected activityStatusHint(): string {
    if (this.isCreate()) {
      return this.i18n.translate('leaveTypeForm.activityHintCreate');
    }
    return this.form.controls.isActive.value
      ? this.i18n.translate('leaveTypeForm.activityOn')
      : this.i18n.translate('leaveTypeForm.activityOff');
  }

  protected paymentHint(): string {
    return this.form.controls.isPaid.value
      ? this.i18n.translate('leaveTypeForm.paymentPaidHint')
      : this.i18n.translate('leaveTypeForm.paymentUnpaidHint');
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/hr/leave-types');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const body = {
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      isPaid: raw.isPaid,
      annualBalanceDays: Number(raw.annualBalanceDays),
      description: raw.description.trim() || null,
      allowBalanceCarryover: raw.allowBalanceCarryover,
    };

    this.saving.set(true);
    if (this.isCreate()) {
      this.leaveTypesApi
        .create(body)
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/hr/leave-types', newId, 'edit'], { replaceUrl: true });
          },
          error: (err: unknown) => this.error.set(resolveLeaveTypeFormError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.leaveTypesApi
      .update(pid, {
        ...body,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('leaveTypeForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(resolveLeaveTypeFormError(err, this.i18n)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.canAccessPage()) {
      return;
    }
    this.detailLoading.set(true);
    this.leaveTypesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(resolveLeaveTypeFormError(err, this.i18n)),
      });
  }

  private patchFromDetail(d: LeaveTypeDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      annualBalanceDays: d.annualBalanceDays,
      isPaid: d.isPaid,
      isActive: d.isActive,
      description: d.description ?? '',
      allowBalanceCarryover: d.allowBalanceCarryover,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
  }
}
