import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { DepartmentsService } from '../../../core/hr/departments.service';
import { EmployeeAttachmentsService } from '../../../core/hr/employee-attachments.service';
import { EmployeeContactInfoService } from '../../../core/hr/employee-contact-info.service';
import { EmployeeContractsService } from '../../../core/hr/employee-contracts.service';
import { EmployeePayrollItemsService } from '../../../core/hr/employee-payroll-items.service';
import { EmployeeSalaryPackageService } from '../../../core/hr/employee-salary-package.service';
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
import type { EmployeeAttachmentDto } from '../../../core/models/employee-attachment.model';
import type { EmployeeContractListItemDto } from '../../../core/models/employee-contract.model';
import type { EmployeeContactInfoDto, EmployeeDetailDto } from '../../../core/models/employee.model';
import type { EmployeePayrollItemDto } from '../../../core/models/employee-payroll-item.model';
import type { EmployeeSalaryPackageDto } from '../../../core/models/salary-package.model';
import type { JobTitleLookupItemDto } from '../../../core/models/job-title.model';
import { normalizeGuidString } from '../../../core/organizations/organization-dto-normalize';
import {
  contractTypeLabelKey,
  employeeDisplayName,
  employeeInitials,
  employmentStatusBadgeClass,
  employmentStatusLabelKey,
  formatEmployeeDate,
  formatEmployeeMoney,
  formatFileSize,
  payrollRunStatusLabelKey,
  resolveEmployeeDetailsError,
} from '../employee.util';
import { payrollItemDescriptionKey } from '../payroll.util';
import { AppButtonComponent } from '../../../shared/components';
import { AppDetailsPageComponent } from '../../../shared/components';
import { AppStatusBadgeComponent } from '../../../shared/components';

type DetailsTabId = 'overview' | 'contacts' | 'salaries' | 'documents';

@Component({
  selector: 'app-employee-details',
  imports: [TranslatePipe, AppDetailsPageComponent, AppButtonComponent, AppStatusBadgeComponent],
  templateUrl: './employee-details.component.html',
  styleUrl: './employee-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeDetailsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly contactApi = inject(EmployeeContactInfoService);
  private readonly contractsApi = inject(EmployeeContractsService);
  private readonly payrollApi = inject(EmployeePayrollItemsService);
  private readonly salaryPackageApi = inject(EmployeeSalaryPackageService);
  private readonly attachmentsApi = inject(EmployeeAttachmentsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly departmentsApi = inject(DepartmentsService);
  private readonly jobTitlesApi = inject(JobTitlesService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly detail = signal<EmployeeDetailDto | null>(null);
  protected readonly contact = signal<EmployeeContactInfoDto | null>(null);
  protected readonly contracts = signal<EmployeeContractListItemDto[]>([]);
  protected readonly payrollItems = signal<EmployeePayrollItemDto[]>([]);
  protected readonly salaryPackage = signal<EmployeeSalaryPackageDto | null>(null);
  protected readonly attachments = signal<EmployeeAttachmentDto[]>([]);
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly departments = signal<DepartmentLookupItemDto[]>([]);
  protected readonly jobTitles = signal<JobTitleLookupItemDto[]>([]);
  protected readonly activeTab = signal<DetailsTabId>('overview');
  protected readonly downloadBusyId = signal<string | null>(null);

  protected readonly lang = computed(() => this.i18n.lang());
  protected readonly contractTypeLabelKey = contractTypeLabelKey;
  protected readonly payrollItemDescriptionKey = payrollItemDescriptionKey;
  protected readonly payrollRunStatusLabelKey = payrollRunStatusLabelKey;
  protected readonly employmentStatusLabelKey = employmentStatusLabelKey;
  protected readonly employmentStatusBadgeClass = employmentStatusBadgeClass;
  protected readonly formatEmployeeDate = formatEmployeeDate;
  protected readonly formatEmployeeMoney = formatEmployeeMoney;
  protected readonly formatFileSize = formatFileSize;

  protected readonly displayName = computed(() => {
    const d = this.detail();
    return d ? employeeDisplayName(d, this.lang()) : '';
  });

  protected readonly initials = computed(() => employeeInitials(this.displayName()));

  protected readonly pageTitle = computed(() => this.displayName() || this.i18n.translate('employeeDetails.pageTitle'));

  protected readonly pageDescription = computed(() => this.detail()?.employeeCode ?? null);

  constructor() {
    afterNextRender(() => {
      this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => this.bootstrap(),
        error: () => this.bootstrap(),
      });
    });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected hasViewPermission(): boolean {
    return authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.edit);
  }

  protected setTab(tab: DetailsTabId): void {
    this.activeTab.set(tab);
  }

  protected back(): void {
    void this.router.navigateByUrl('/app/hr/employees');
  }

  protected edit(): void {
    const d = this.detail();
    if (!d || !this.hasEditPermission()) {
      return;
    }
    void this.router.navigate(['/app/hr/employees', d.publicId, 'edit']);
  }

  protected branchLabel(publicId: string): string {
    const key = normalizeGuidString(publicId) || publicId;
    const b = this.branches().find((x) => (normalizeGuidString(x.publicId) || x.publicId) === key);
    if (!b) {
      return '—';
    }
    return this.lang() === 'en' ? b.nameEn : b.nameAr;
  }

  protected departmentLabel(publicId: string | null): string {
    const pid = publicId?.trim();
    if (!pid) {
      return '—';
    }
    const key = normalizeGuidString(pid) || pid;
    const d = this.departments().find((x) => (normalizeGuidString(x.publicId) || x.publicId) === key);
    if (!d) {
      return '—';
    }
    return this.lang() === 'en' ? d.nameEn : d.nameAr;
  }

  protected jobTitleLabel(publicId: string | null): string {
    const pid = publicId?.trim();
    if (!pid) {
      return '—';
    }
    const key = normalizeGuidString(pid) || pid;
    const j = this.jobTitles().find((x) => (normalizeGuidString(x.publicId) || x.publicId) === key);
    if (!j) {
      return '—';
    }
    return this.lang() === 'en' ? j.nameEn : j.nameAr;
  }

  protected genderLabel(gender: number): string {
    return gender === 2 ? this.i18n.translate('employeeForm.genderFemale') : this.i18n.translate('employeeForm.genderMale');
  }

  protected maritalLabel(status: number): string {
    switch (status) {
      case 2:
        return this.i18n.translate('employeeForm.maritalMarried');
      case 3:
        return this.i18n.translate('employeeForm.maritalDivorced');
      case 4:
        return this.i18n.translate('employeeForm.maritalWidowed');
      default:
        return this.i18n.translate('employeeForm.maritalSingle');
    }
  }

  protected statusSeverity(): 'success' | 'warn' | 'danger' | 'secondary' {
    const className = this.detail() ? this.employmentStatusBadgeClass(this.detail()!.employmentStatus) : '';
    if (className.includes('active')) {
      return 'success';
    }
    if (className.includes('terminated')) {
      return 'danger';
    }
    if (className.includes('suspended')) {
      return 'warn';
    }
    return 'secondary';
  }

  protected hasContactData(c: EmployeeContactInfoDto): boolean {
    return !!(
      c.personalMobile?.trim() ||
      c.personalEmail?.trim() ||
      c.emergencyContactName?.trim() ||
      c.emergencyPhone?.trim() ||
      c.city?.trim() ||
      c.addressDetails?.trim()
    );
  }

  protected downloadAttachment(att: EmployeeAttachmentDto): void {
    const d = this.detail();
    if (!d) {
      return;
    }
    this.downloadBusyId.set(att.publicId);
    this.attachmentsApi
      .download(d.publicId, att.publicId)
      .pipe(
        finalize(() => this.downloadBusyId.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = att.fileName;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (err: unknown) => this.error.set(resolveEmployeeDetailsError(err, this.i18n)),
      });
  }

  private bootstrap(): void {
    this.branchLookup
      .getLookup()
      .pipe(catchError(() => of([] as BranchLookupItem[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.branches.set(items));
    this.departmentsApi
      .lookup()
      .pipe(catchError(() => of([] as DepartmentLookupItemDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.departments.set(items));
    this.jobTitlesApi
      .lookup()
      .pipe(catchError(() => of([] as JobTitleLookupItemDto[])), takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.jobTitles.set(items));
  }

  private load(): void {
    if (!this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    const pid = this.route.snapshot.paramMap.get('publicId')?.trim();
    if (!pid) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('employeeForm.errorGeneric'));
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      detail: this.employeesApi.getByPublicId(pid),
      contact: this.contactApi.get(pid).pipe(catchError(() => of(null))),
      contracts: this.contractsApi
        .listPaged({ pageNumber: 1, pageSize: 100, employeePublicId: pid })
        .pipe(catchError(() => of({ items: [] as EmployeeContractListItemDto[], totalCount: 0, totalPages: 0, pageNumber: 1, pageSize: 100 }))),
      payroll: this.payrollApi
        .listByEmployee(pid, { pageNumber: 1, pageSize: 50 })
        .pipe(catchError(() => of({ items: [] as EmployeePayrollItemDto[], totalCount: 0, totalPages: 0, pageNumber: 1, pageSize: 50 }))),
      attachments: this.attachmentsApi.list(pid).pipe(catchError(() => of([] as EmployeeAttachmentDto[]))),
      salaryPackage: this.salaryPackageApi.get(pid).pipe(catchError(() => of(null))),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.detail.set(r.detail);
          this.contact.set(r.contact);
          this.contracts.set(r.contracts.items ?? []);
          this.payrollItems.set(r.payroll.items ?? []);
          this.attachments.set(r.attachments);
          this.salaryPackage.set(r.salaryPackage);
        },
        error: (err: unknown) => this.error.set(resolveEmployeeDetailsError(err, this.i18n)),
      });
  }
}
