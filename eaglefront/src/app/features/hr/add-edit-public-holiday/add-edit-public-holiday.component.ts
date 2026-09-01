import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, startWith } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { clearFormValidationReveal, revealFormValidationErrors } from '../../../core/forms/reveal-form-validation.util';
import { entityNameValidators } from '../../../core/forms/entity-name.validators';
import {
  PUBLIC_HOLIDAY_PERMISSIONS,
  authHasPublicHolidayPermission,
} from '../../../core/hr/public-holiday-permissions';
import { PublicHolidaysService } from '../../../core/hr/public-holidays.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { PublicHolidayDetailDto } from '../../../core/models/public-holiday.model';
import { publicHolidayPeriodLabel, resolvePublicHolidayFormError } from '../public-holiday.util';

function toDateAfterFromValidator(control: AbstractControl): ValidationErrors | null {
  const from = control.parent?.get('fromDate')?.value;
  const to = control.value;
  if (!from || !to) {
    return null;
  }
  return to >= from ? null : { dateRange: true };
}

@Component({
  selector: 'app-add-edit-public-holiday',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent, AppDateInputComponent],
  templateUrl: './add-edit-public-holiday.component.html',
  styleUrls: ['./add-edit-public-holiday.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditPublicHolidayComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PublicHolidaysService);
  private readonly branchLookup = inject(BranchLookupService);

  protected readonly lang = this.i18n.lang;
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: [''],
    nameAr: ['', entityNameValidators()],
    nameEn: ['', entityNameValidators()],
    fromDate: ['', Validators.required],
    toDate: ['', [Validators.required, toDateAfterFromValidator]],
    isPaid: [true],
    isActive: [true],
  });
  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  protected readonly fromDateValue = toSignal(
    this.form.controls.fromDate.valueChanges.pipe(startWith(this.form.controls.fromDate.value)),
    { initialValue: this.form.controls.fromDate.value },
  );

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'publicHolidayForm.pageTitleCreate' : 'publicHolidayForm.pageTitleEdit',
  );
  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'publicHolidayForm.pageSubtitleCreate' : 'publicHolidayForm.pageSubtitleEdit',
  );
  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'publicHolidayForm.breadcrumbCreate' : 'publicHolidayForm.breadcrumbEdit',
  );

  protected readonly summaryName = computed(() => {
    const name = this.formValue().nameAr?.trim() ?? '';
    return name || this.i18n.translate('publicHolidayForm.summaryNameEmpty');
  });

  protected readonly summaryPeriod = computed(() => {
    const from = this.formValue().fromDate ?? '';
    const to = this.formValue().toDate ?? '';
    if (!from || !to) {
      return '—';
    }
    return publicHolidayPeriodLabel(
      { fromDate: from, toDate: to } as PublicHolidayDetailDto,
      this.i18n.lang(),
    );
  });

  protected readonly summaryScope = computed(() => {
    const branchId = this.formValue().branchPublicId?.trim() ?? '';
    if (!branchId) {
      return this.i18n.translate('publicHolidayForm.branchCompanyWide');
    }
    const branch = this.branches().find((b) => b.publicId === branchId);
    if (!branch) {
      return this.i18n.translate('publicHolidayManagement.scopeBranch');
    }
    return this.branchLabel(branch);
  });

  protected readonly summaryPaid = computed(() =>
    this.formValue().isPaid
      ? this.i18n.translate('publicHolidayManagement.paidYes')
      : this.i18n.translate('publicHolidayManagement.paidNo'),
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('publicHolidayForm.noPermission'), 'add-edit-public-holiday-perm-0');
      }
    });

    const pid = this.route.snapshot.paramMap.get('publicId');
    const isNew = this.route.snapshot.url.some((s) => s.path === 'new');
    this.isCreate.set(isNew || !pid);
    this.publicId.set(pid && !isNew ? pid : null);

    if (this.isCreate()) {
      this.form.controls.isActive.disable({ emitEvent: false });
    }

    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => this.branches.set(items ?? []),
        error: () => this.branches.set([]),
      });

    this.form.controls.fromDate.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.toDate.updateValueAndValidity({ emitEvent: false }));

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    if (!this.isCreate() && this.publicId() && this.canAccessPage()) {
      this.loadDetail(this.publicId()!);
    }
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.create)
      : authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.create)
      : authHasPublicHolidayPermission(this.auth, PUBLIC_HOLIDAY_PERMISSIONS.view);
  }

  protected branchLabel(b: BranchLookupItem): string {
    return this.i18n.lang() === 'en' ? b.nameEn || b.nameAr : b.nameAr || b.nameEn;
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/hr/public-holidays');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }
    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const body = {
      branchPublicId: raw.branchPublicId.trim() || null,
      nameAr: raw.nameAr.trim(),
      nameEn: raw.nameEn.trim(),
      fromDate: raw.fromDate,
      toDate: raw.toDate,
      isPaid: raw.isPaid,
      isActive: raw.isActive,
    };

    this.saving.set(true);
    if (this.isCreate()) {
      this.api
        .create(body)
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/hr/public-holidays', newId], { replaceUrl: true });
          },
          error: (err: unknown) => this.error.set(resolvePublicHolidayFormError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.api
      .update(pid, body)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('publicHolidayForm.saveSuccess'));
          clearFormValidationReveal(this.showFieldErrors);
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(resolvePublicHolidayFormError(err, this.i18n)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.canAccessPage()) {
      return;
    }
    this.detailLoading.set(true);
    this.api
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(resolvePublicHolidayFormError(err, this.i18n)),
      });
  }

  private patchFromDetail(d: PublicHolidayDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    this.form.patchValue({
      branchPublicId: d.branchPublicId ?? '',
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      fromDate: d.fromDate,
      toDate: d.toDate,
      isPaid: d.isPaid,
      isActive: d.isActive,
    });
  }
}
