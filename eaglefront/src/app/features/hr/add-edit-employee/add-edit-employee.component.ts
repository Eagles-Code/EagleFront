import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewChild,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { shouldShowFieldError } from '../../../core/forms/field-error.util';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';
import { DepartmentsService } from '../../../core/hr/departments.service';
import {
  EMPLOYEE_PERMISSIONS,
  authHasEmployeePermission,
} from '../../../core/hr/employee-permissions';
import { EmployeesService } from '../../../core/hr/employees.service';
import { JobTitlesService } from '../../../core/hr/job-titles.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import type { DepartmentLookupItemDto } from '../../../core/models/department.model';
import type { EmployeeDetailDto } from '../../../core/models/employee.model';
import {
  EMPLOYMENT_ACTIVE,
  GENDER_MALE,
  MARITAL_SINGLE,
} from '../../../core/models/employee.model';
import type { JobTitleLookupItemDto } from '../../../core/models/job-title.model';
import type { UserListItemDto } from '../../../core/models/users.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import { UsersService } from '../../../core/users/users.service';
import { resolveEmployeeFormError } from '../employee.util';
import { EmployeeContactsTabComponent } from './tabs/employee-contacts-tab.component';
import { EmployeeDocumentsTabComponent } from './tabs/employee-documents-tab.component';
import { EmployeeSalariesTabComponent } from './tabs/employee-salaries-tab.component';

export type EmployeeFormTabId = 'general' | 'contacts' | 'salaries' | 'documents';

const TAB_IDS: EmployeeFormTabId[] = ['general', 'contacts', 'salaries', 'documents'];

const EMPLOYEE_FORM_TABS: ReadonlyArray<{ id: EmployeeFormTabId; labelKey: string; icon: string }> = [
  { id: 'general', labelKey: 'employeeForm.tabGeneral', icon: 'person' },
  { id: 'contacts', labelKey: 'employeeForm.tabContacts', icon: 'contacts' },
  { id: 'salaries', labelKey: 'employeeForm.tabSalaries', icon: 'payments' },
  { id: 'documents', labelKey: 'employeeForm.tabDocuments', icon: 'description' },
];

@Component({
  selector: 'app-add-edit-employee',
  imports: [
    RouterLink,
    TranslatePipe,
    ReactiveFormsModule,
    FormFieldFooterComponent,
    EmployeeContactsTabComponent,
    EmployeeSalariesTabComponent,
    EmployeeDocumentsTabComponent,
  ],
  templateUrl: './add-edit-employee.component.html',
  styleUrls: ['./add-edit-employee.component.scss', '../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditEmployeeComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  @ViewChild(EmployeeContactsTabComponent) private contactsTab?: EmployeeContactsTabComponent;
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly departmentsApi = inject(DepartmentsService);
  private readonly jobTitlesApi = inject(JobTitlesService);
  private readonly usersApi = inject(UsersService);

  protected readonly lang = this.i18n.lang;
  protected readonly shouldShowFieldError = shouldShowFieldError;
  protected readonly tabs = EMPLOYEE_FORM_TABS;

  protected readonly catalogLoading = signal(true);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);  protected readonly isCreate = signal(true);
  protected readonly publicId = signal<string | null>(null);
  protected readonly activeTab = signal<EmployeeFormTabId>('general');

  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly departments = signal<DepartmentLookupItemDto[]>([]);
  protected readonly jobTitles = signal<JobTitleLookupItemDto[]>([]);
  protected readonly users = signal<UserListItemDto[]>([]);
  protected readonly canLoadUsers = signal(false);
  private readonly detailSnapshot = signal<EmployeeDetailDto | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    employeeCode: [{ value: '', disabled: true }],
    firstNameAr: ['', arabicNameValidators()],
    firstNameEn: ['', englishNameValidators()],
    lastNameAr: ['', arabicNameValidators()],
    lastNameEn: ['', englishNameValidators()],
    nationalId: [''],
    birthDate: [''],
    gender: [GENDER_MALE, Validators.required],
    maritalStatus: [MARITAL_SINGLE, Validators.required],
    branchPublicId: ['', Validators.required],
    departmentPublicId: [''],
    jobTitlePublicId: [''],
    userPublicId: [''],
    hireDate: ['', Validators.required],
    terminationDate: [''],
    employmentStatus: [EMPLOYMENT_ACTIVE, Validators.required],
  });

  protected readonly tabsEnabled = computed(() => !this.isCreate() && !!this.publicId());

  protected readonly pageTitleKey = computed(() =>
    this.isCreate() ? 'employeeForm.pageTitleCreate' : 'employeeForm.pageTitleEdit',
  );

  protected readonly pageSubtitleKey = computed(() =>
    this.isCreate() ? 'employeeForm.pageSubtitleCreate' : 'employeeForm.pageSubtitleEdit',
  );

  protected readonly breadcrumbKey = computed(() =>
    this.isCreate() ? 'employeeForm.breadcrumbCreate' : 'employeeForm.breadcrumbEdit',
  );

  constructor() {
    effect(() => {
      if (!this.canAccessPage()) {
        toastPermissionWarning(this.toast, this.i18n.translate('employeeForm.noPermission'), 'add-edit-employee-perm-0');
      }
      if (!this.tabsEnabled()) {
        toastPermissionWarning(this.toast, this.i18n.translate('employeeForm.tabsDisabledHint'), 'add-edit-employee-perm-1');
      }
    });

    const tab = this.route.snapshot.queryParamMap.get('tab') as EmployeeFormTabId | null;
    if (tab && TAB_IDS.includes(tab)) {
      this.activeTab.set(tab);
    }

    combineLatest([this.route.paramMap, this.route.url])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, url]) => {
        const pid = params.get('publicId');
        const isNew = url.some((s) => s.path === 'new');
        this.isCreate.set(isNew || !pid);
        this.publicId.set(pid && !isNew ? pid : null);
        this.ensureValidActiveTab();
        if (!this.isCreate() && pid && this.canAccessPage()) {
          this.loadDetail(pid);
        }
      });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const t = params.get('tab') as EmployeeFormTabId | null;
      if (t && TAB_IDS.includes(t) && !this.tabDisabled(t)) {
        this.activeTab.set(t);
      } else {
        this.ensureValidActiveTab();
      }
    });

    afterNextRender(() => {
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
      this.loadCatalogs();
    });
  }

  protected tabDisabled(tabId: EmployeeFormTabId): boolean {
    if (tabId === 'general') {
      return false;
    }
    return !this.tabsEnabled();
  }

  protected setTab(tabId: EmployeeFormTabId): void {
    if (this.tabDisabled(tabId)) {
      return;
    }
    this.activeTab.set(tabId);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tabId },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected userLabel(u: UserListItemDto): string {
    const name = this.i18n.lang() === 'en' ? u.fullNameEn || u.fullNameAr : u.fullNameAr || u.fullNameEn;
    return name?.trim() || u.userName || u.email;
  }

  protected hasSavePermission(): boolean {
    return this.isCreate()
      ? authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.create)
      : authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.edit);
  }

  protected canAccessPage(): boolean {
    return this.isCreate()
      ? authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.create)
      : authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.view);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/hr/employees');
  }

  protected save(): void {
    if (this.activeTab() === 'contacts') {
      this.contactsTab?.trySave();
      return;
    }
    if (this.activeTab() === 'documents') {
      return;
    }
    if (this.activeTab() !== 'general') {
      return;
    }
    this.saveGeneral();
  }

  protected onDocumentsUploaded(): void {
    this.success.set(this.i18n.translate('employeeDocuments.uploadSuccess'));  }

  protected onDocumentsUploadFailed(message: string): void {
    this.error.set(message);  }

  protected onContactsSaved(): void {
    this.success.set(this.i18n.translate('employeeContacts.saveSuccess'));  }

  protected onSalaryDataChanged(): void {
    const pid = this.publicId();
    if (pid) {
      this.loadDetail(pid);
    }
  }

  protected onContactsSaveFailed(message: string): void {
    this.error.set(message);  }

  private saveGeneral(): void {
    if (!this.hasSavePermission()) {
      return;
    }    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    this.showFieldErrors.set(false);
    const raw = this.form.getRawValue();
    const snap = this.detailSnapshot();
    const payload = {
      branchPublicId: raw.branchPublicId.trim(),
      userPublicId: raw.userPublicId.trim() || null,
      departmentPublicId: raw.departmentPublicId.trim() || null,
      jobTitlePublicId: raw.jobTitlePublicId.trim() || null,
      firstNameAr: raw.firstNameAr.trim(),
      firstNameEn: raw.firstNameEn.trim(),
      lastNameAr: raw.lastNameAr.trim(),
      lastNameEn: raw.lastNameEn.trim(),
      nationalId: raw.nationalId.trim() || null,
      gender: raw.gender,
      maritalStatus: raw.maritalStatus,
      birthDate: raw.birthDate.trim() || null,
      hireDate: raw.hireDate.trim(),
      terminationDate: raw.terminationDate.trim() || null,
      employmentStatus: raw.employmentStatus,
      basicSalary: snap?.basicSalary ?? 0,
      insurableSalary: snap?.insurableSalary ?? null,
      isSocialInsuranceEnrolled: snap?.isSocialInsuranceEnrolled ?? true,
      socialInsuranceOverridePct: snap?.socialInsuranceOverridePct ?? null,
      isHealthInsuranceEnrolled: snap?.isHealthInsuranceEnrolled ?? true,
      healthInsuranceOverrideAmount: snap?.healthInsuranceOverrideAmount ?? null,
      healthInsuranceOverridePct: snap?.healthInsuranceOverridePct ?? null,
    };

    this.saving.set(true);
    if (this.isCreate()) {
      this.employeesApi
        .create(payload)
        .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (newId) => {
            void this.router.navigate(['/app/hr/employees', newId, 'edit'], {
              queryParams: { tab: 'salaries' },
              replaceUrl: true,
            });
          },
          error: (err: unknown) => this.error.set(resolveEmployeeFormError(err, this.i18n)),
        });
      return;
    }

    const pid = this.publicId();
    if (!pid) {
      this.saving.set(false);
      return;
    }
    this.employeesApi
      .update(pid, payload)
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('employeeForm.saveSuccess'));
          this.loadDetail(pid);
        },
        error: (err: unknown) => this.error.set(resolveEmployeeFormError(err, this.i18n)),
      });
  }

  private loadCatalogs(): void {
    this.catalogLoading.set(true);
    this.canLoadUsers.set(
      this.auth.hasPermission('core.user.view') || this.auth.tokenHasPermission('Core.User.View'),
    );

    this.branchLookup
      .getLookup()
      .pipe(
        catchError(() => of([] as BranchLookupItem[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((items) => this.branches.set(items));

    this.departmentsApi
      .lookup()
      .pipe(catchError(() => of([] as DepartmentLookupItemDto[])))
      .subscribe((items) => this.departments.set(items));

    this.jobTitlesApi
      .lookup()
      .pipe(catchError(() => of([] as JobTitleLookupItemDto[])))
      .subscribe((items) => this.jobTitles.set(items));

    if (this.canLoadUsers()) {
      this.usersApi
        .listPaged({ pageNumber: 1, pageSize: 200, includeInactive: false })
        .pipe(catchError(() => of({ items: [], totalCount: 0, totalPages: 0, pageNumber: 1, pageSize: 200 })))
        .subscribe((r) => this.users.set(r.items ?? []));
    }

    this.catalogLoading.set(false);
  }

  private loadDetail(publicId: string): void {
    if (!this.canAccessPage()) {
      return;
    }
    this.detailLoading.set(true);
    this.employeesApi
      .getByPublicId(publicId)
      .pipe(finalize(() => this.detailLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => this.patchFromDetail(d),
        error: (err: unknown) => this.error.set(resolveEmployeeFormError(err, this.i18n)),
      });
  }

  private patchFromDetail(d: EmployeeDetailDto): void {
    this.detailSnapshot.set(d);
    this.form.patchValue({
      firstNameAr: d.firstNameAr,
      firstNameEn: d.firstNameEn,
      lastNameAr: d.lastNameAr,
      lastNameEn: d.lastNameEn,
      nationalId: d.nationalId ?? '',
      birthDate: d.birthDate ?? '',
      gender: d.gender,
      maritalStatus: d.maritalStatus,
      branchPublicId: normalizeGuidString(d.branchPublicId) || d.branchPublicId,
      departmentPublicId: normalizeGuidString(d.departmentPublicId ?? '') || d.departmentPublicId || '',
      jobTitlePublicId: normalizeGuidString(d.jobTitlePublicId ?? '') || d.jobTitlePublicId || '',
      userPublicId: normalizeGuidString(d.userPublicId ?? '') || d.userPublicId || '',
      hireDate: d.hireDate,
      terminationDate: d.terminationDate ?? '',
      employmentStatus: d.employmentStatus,
    });
    this.form.controls.employeeCode.enable({ emitEvent: false });
    this.form.patchValue({ employeeCode: d.employeeCode });
    this.form.controls.employeeCode.disable({ emitEvent: false });
  }

  private ensureValidActiveTab(): void {
    if (this.tabDisabled(this.activeTab())) {
      this.activeTab.set('general');
    }
  }
}
