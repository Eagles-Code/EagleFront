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
import { revealFormValidationErrors, clearFormValidationReveal } from '../../../core/forms/reveal-form-validation.util';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { DepartmentsService } from '../../../core/hr/departments.service';
import {
  JOB_TITLE_PERMISSIONS,
  authHasJobTitlePermission,
} from '../../../core/hr/job-title-permissions';
import { JobTitlesService } from '../../../core/hr/job-titles.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { DepartmentLookupItemDto } from '../../../core/models/department.model';
import type { JobTitleDetailDto } from '../../../core/models/job-title.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { resolveJobTitleFormError } from '../job-title.util';

@Component({
  selector: 'app-add-edit-job-title',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent],
  templateUrl: './add-edit-job-title.component.html',
  styleUrls: ['./add-edit-job-title.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditJobTitleComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly jobTitlesApi = inject(JobTitlesService);
  private readonly departmentsApi = inject(DepartmentsService);

  protected readonly lang = this.i18n.lang;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly saving = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly departments = signal<DepartmentLookupItemDto[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    code: [{ value: '', disabled: true }],
    departmentPublicId: ['', Validators.required],
    nameAr: ['', arabicNameValidators()],
    nameEn: ['', englishNameValidators()],
    isActive: [true],
  });

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'jobTitleForm.pageTitleCreate' : 'jobTitleForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'jobTitleForm.pageSubtitleCreate' : 'jobTitleForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'jobTitleForm.breadcrumbCreate' : 'jobTitleForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('jobTitleForm.noPermission'), 'add-edit-job-title-perm-0');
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
    this.loadCatalogsAndMaybeDetail();
  }

  protected departmentOptionLabel(dept: DepartmentLookupItemDto): string {
    return this.i18n.lang() === 'en' ? dept.nameEn : dept.nameAr;
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasJobTitlePermission(this.auth, JOB_TITLE_PERMISSIONS.create)
      : authHasJobTitlePermission(this.auth, JOB_TITLE_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasJobTitlePermission(this.auth, JOB_TITLE_PERMISSIONS.create)
      : authHasJobTitlePermission(this.auth, JOB_TITLE_PERMISSIONS.view);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/hr/job-titles');
  }

  protected save(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      revealFormValidationErrors(this.form, this.showFieldErrors);
      return;
    }
    const raw = this.form.getRawValue();
    const nameAr = raw.nameAr.trim();
    const nameEn = raw.nameEn.trim();
    const departmentPublicId = raw.departmentPublicId.trim() || null;

    this.saving.set(true);
    if (this.isCreate()) {
      this.jobTitlesApi
        .create({ nameAr, nameEn, departmentPublicId })
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => void this.router.navigateByUrl('/app/hr/job-titles'),
          error: (err: unknown) => this.error.set(resolveJobTitleFormError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.jobTitlesApi
      .update(pid, {
        nameAr,
        nameEn,
        departmentPublicId,
        isActive: raw.isActive,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('jobTitleForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(resolveJobTitleFormError(err, this.i18n)),
      });
  }

  private loadCatalogsAndMaybeDetail(): void {
    this.catalogLoading.set(true);    this.departmentsApi
      .lookup()
      .pipe(
        catchError(() => of([] as DepartmentLookupItemDto[])),
        finalize(() => this.catalogLoading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (departments) => {
          this.departments.set(departments);
          if (!this.isCreate() && this.publicId() && this.canAccessPage()) {
            this.loadDetail(this.publicId()!);
          }
        },
        error: (err: unknown) => this.error.set(resolveJobTitleFormError(err, this.i18n)),
      });
  }

  private loadDetail(publicId: string): void {
    if (!this.canAccessPage()) {
      return;
    }
    this.detailLoading.set(true);
    this.jobTitlesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(resolveJobTitleFormError(err, this.i18n)),
      });
  }

  private patchFromDetail(d: JobTitleDetailDto): void {
    this.form.controls.isActive.enable({ emitEvent: false });
    const deptId = normalizeGuidString(d.departmentPublicId ?? '') || d.departmentPublicId || '';
    this.form.patchValue({
      nameAr: d.nameAr,
      nameEn: d.nameEn,
      departmentPublicId: deptId,
      isActive: d.isActive,
    });
    this.form.controls.code.enable({ emitEvent: false });
    this.form.patchValue({ code: d.code });
    this.form.controls.code.disable({ emitEvent: false });
  }
}
