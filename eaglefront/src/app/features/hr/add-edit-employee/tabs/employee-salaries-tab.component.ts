import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  EMPLOYEE_CONTRACT_PERMISSIONS,
  authHasEmployeeContractPermission,
} from '../../../../core/hr/employee-contract-permissions';
import {
  EMPLOYEE_PERMISSIONS,
  authHasEmployeePermission,
} from '../../../../core/hr/employee-permissions';
import { EmployeeContractsService } from '../../../../core/hr/employee-contracts.service';
import { EmployeePayrollItemsService } from '../../../../core/hr/employee-payroll-items.service';
import { EmployeeSalaryPreviewService } from '../../../../core/hr/employee-salary-preview.service';
import { EmployeesService } from '../../../../core/hr/employees.service';
import { HrPayrollPoliciesService } from '../../../../core/hr/hr-payroll-policies.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { ContractType, EmployeeContractListItemDto } from '../../../../core/models/employee-contract.model';
import { CONTRACT_PERMANENT } from '../../../../core/models/employee-contract.model';
import type { EmployeeDetailDto } from '../../../../core/models/employee.model';
import type { EmployeePayrollItemDto } from '../../../../core/models/employee-payroll-item.model';
import type { HealthInsuranceMode } from '../../../../core/models/hr-settings.model';
import type { EmployeeSalaryPreviewDto } from '../../../../core/models/salary-preview.model';
import { normalizeGuidString } from '../../../../core/organizations/organization-dto-normalize';
import {
  contractTypeLabelKey,
  formatEmployeeDate,
  formatEmployeeMoney,
  payrollItemTypeLabelKey,
  payrollRunStatusLabelKey,
  resolveEmployeeContractsError,
  resolveEmployeeFormError,
} from '../../employee.util';

@Component({
  selector: 'app-employee-salaries-tab',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule],
  templateUrl: './employee-salaries-tab.component.html',
  styleUrl: './employee-salaries-tab.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeSalariesTabComponent {
  readonly employeePublicId = input.required<string>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly contractsApi = inject(EmployeeContractsService);
  private readonly payrollApi = inject(EmployeePayrollItemsService);
  private readonly employeesApi = inject(EmployeesService);
  private readonly previewApi = inject(EmployeeSalaryPreviewService);
  private readonly policiesApi = inject(HrPayrollPoliciesService);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly savingInsurance = signal(false);
  protected readonly previewLoading = signal(false);
  protected readonly contracts = signal<EmployeeContractListItemDto[]>([]);
  protected readonly payrollItems = signal<EmployeePayrollItemDto[]>([]);
  protected readonly employee = signal<EmployeeDetailDto | null>(null);
  protected readonly preview = signal<EmployeeSalaryPreviewDto | null>(null);
  protected readonly healthInsuranceMode = signal<HealthInsuranceMode>(2);
  protected readonly error = signal<string | null>(null);
  protected readonly insuranceSuccess = signal<string | null>(null);
  protected readonly showForm = signal(false);
  protected readonly editingId = signal<string | null>(null);

  protected readonly contractTypeLabelKey = contractTypeLabelKey;
  protected readonly payrollItemTypeLabelKey = payrollItemTypeLabelKey;
  protected readonly payrollRunStatusLabelKey = payrollRunStatusLabelKey;
  protected readonly formatEmployeeDate = formatEmployeeDate;
  protected readonly formatEmployeeMoney = formatEmployeeMoney;

  protected readonly form = this.fb.nonNullable.group({
    contractType: [CONTRACT_PERMANENT as ContractType, Validators.required],
    startDate: ['', Validators.required],
    endDate: [''],
    basicSalary: [0, [Validators.required, Validators.min(0)]],
    housingAllowance: [0, Validators.min(0)],
    transportationAllowance: [0, Validators.min(0)],
    isActive: [true],
  });

  protected readonly insuranceForm = this.fb.group({
    insurableSalary: [null as number | null, Validators.min(0)],
    isSocialInsuranceEnrolled: [true],
    socialInsuranceOverridePct: [null as number | null, Validators.min(0)],
    isHealthInsuranceEnrolled: [true],
    healthInsuranceOverrideAmount: [null as number | null, Validators.min(0)],
    healthInsuranceOverridePct: [null as number | null, Validators.min(0)],
  });

  constructor() {
    effect(() => {
      const pid = this.employeePublicId();
      if (pid) {
        this.reload(pid);
      }
    });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected hasCreate(): boolean {
    return authHasEmployeeContractPermission(this.auth, EMPLOYEE_CONTRACT_PERMISSIONS.create);
  }

  protected hasEdit(): boolean {
    return authHasEmployeeContractPermission(this.auth, EMPLOYEE_CONTRACT_PERMISSIONS.edit);
  }

  protected hasDelete(): boolean {
    return authHasEmployeeContractPermission(this.auth, EMPLOYEE_CONTRACT_PERMISSIONS.delete);
  }

  protected canEditInsurance(): boolean {
    return authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.edit);
  }

  protected isHealthPercentageMode(): boolean {
    return this.healthInsuranceMode() === 1;
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.form.reset({
      contractType: CONTRACT_PERMANENT,
      startDate: '',
      endDate: '',
      basicSalary: 0,
      housingAllowance: 0,
      transportationAllowance: 0,
      isActive: true,
    });
    this.showForm.set(true);
  }

  protected openEdit(row: EmployeeContractListItemDto): void {
    if (!this.hasEdit()) {
      return;
    }
    this.editingId.set(row.publicId);
    this.contractsApi
      .getByPublicId(row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (d) => {
          this.form.patchValue({
            contractType: d.contractType,
            startDate: d.startDate,
            endDate: d.endDate ?? '',
            basicSalary: d.basicSalary,
            housingAllowance: d.housingAllowance ?? 0,
            transportationAllowance: d.transportationAllowance ?? 0,
            isActive: d.isActive,
          });
          this.showForm.set(true);
        },
        error: (err: unknown) => this.error.set(resolveEmployeeContractsError(err, this.i18n)),
      });
  }

  protected cancelForm(): void {
    this.showForm.set(false);
    this.editingId.set(null);
  }

  protected saveContract(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const pid = this.employeePublicId();
    const raw = this.form.getRawValue();
    const endDate = raw.endDate.trim() || null;
    const payload = {
      employeePublicId: pid,
      contractType: raw.contractType,
      startDate: raw.startDate.trim(),
      endDate,
      basicSalary: Number(raw.basicSalary),
      housingAllowance: raw.housingAllowance ? Number(raw.housingAllowance) : null,
      transportationAllowance: raw.transportationAllowance ? Number(raw.transportationAllowance) : null,
    };

    this.saving.set(true);
    this.error.set(null);
    const editId = this.editingId();
    const onDone = {
      next: () => {
        this.showForm.set(false);
        this.editingId.set(null);
        this.reload(pid);
      },
      error: (err: unknown) => this.error.set(resolveEmployeeContractsError(err, this.i18n)),
    };
    const donePipe = finalize(() => this.saving.set(false));

    if (editId) {
      this.contractsApi
        .update(editId, { ...payload, isActive: raw.isActive })
        .pipe(donePipe, takeUntilDestroyed(this.destroyRef))
        .subscribe(onDone);
      return;
    }

    this.contractsApi
      .create(payload)
      .pipe(donePipe, takeUntilDestroyed(this.destroyRef))
      .subscribe(onDone);
  }

  protected saveInsurance(): void {
    const emp = this.employee();
    if (!emp || !this.canEditInsurance()) {
      return;
    }
    const raw = this.insuranceForm.getRawValue();
    const payload = {
      branchPublicId: normalizeGuidString(emp.branchPublicId) || emp.branchPublicId,
      userPublicId: emp.userPublicId,
      departmentPublicId: emp.departmentPublicId,
      jobTitlePublicId: emp.jobTitlePublicId,
      firstNameAr: emp.firstNameAr,
      firstNameEn: emp.firstNameEn,
      lastNameAr: emp.lastNameAr,
      lastNameEn: emp.lastNameEn,
      nationalId: emp.nationalId,
      gender: emp.gender,
      maritalStatus: emp.maritalStatus,
      birthDate: emp.birthDate,
      hireDate: emp.hireDate,
      terminationDate: emp.terminationDate,
      employmentStatus: emp.employmentStatus,
      basicSalary: emp.basicSalary,
      insurableSalary: raw.insurableSalary ?? null,
      isSocialInsuranceEnrolled: !!raw.isSocialInsuranceEnrolled,
      socialInsuranceOverridePct: raw.socialInsuranceOverridePct ?? null,
      isHealthInsuranceEnrolled: !!raw.isHealthInsuranceEnrolled,
      healthInsuranceOverrideAmount: raw.healthInsuranceOverrideAmount ?? null,
      healthInsuranceOverridePct: raw.healthInsuranceOverridePct ?? null,
    };

    this.savingInsurance.set(true);
    this.error.set(null);
    this.insuranceSuccess.set(null);
    this.employeesApi
      .update(emp.publicId, payload)
      .pipe(finalize(() => this.savingInsurance.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.insuranceSuccess.set(this.i18n.translate('employeeInsurance.saveSuccess'));
          this.reload(emp.publicId);
        },
        error: (err: unknown) => this.error.set(resolveEmployeeFormError(err, this.i18n)),
      });
  }

  protected deleteContract(row: EmployeeContractListItemDto): void {
    if (!this.hasDelete()) {
      return;
    }
    if (!globalThis.confirm?.(this.i18n.translate('employeeContracts.confirmDelete'))) {
      return;
    }
    this.contractsApi
      .delete(row.publicId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.reload(this.employeePublicId()),
        error: (err: unknown) => this.error.set(resolveEmployeeContractsError(err, this.i18n)),
      });
  }

  private reload(employeePublicId: string): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      contracts: this.contractsApi.listPaged({ pageNumber: 1, pageSize: 100, employeePublicId }),
      employee: this.employeesApi.getByPublicId(employeePublicId),
      policies: this.policiesApi.get(),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ contracts, employee, policies }) => {
          this.contracts.set(contracts.items ?? []);
          this.employee.set(employee);
          this.healthInsuranceMode.set(policies.healthInsuranceMode);
          this.insuranceForm.patchValue({
            insurableSalary: employee.insurableSalary,
            isSocialInsuranceEnrolled: employee.isSocialInsuranceEnrolled,
            socialInsuranceOverridePct: employee.socialInsuranceOverridePct,
            isHealthInsuranceEnrolled: employee.isHealthInsuranceEnrolled,
            healthInsuranceOverrideAmount: employee.healthInsuranceOverrideAmount,
            healthInsuranceOverridePct: employee.healthInsuranceOverridePct,
          });
          this.loadPreview(employeePublicId);
        },
        error: (err: unknown) => this.error.set(resolveEmployeeContractsError(err, this.i18n)),
      });

    this.payrollApi
      .listByEmployee(employeePublicId, { pageNumber: 1, pageSize: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.payrollItems.set(r.items ?? []),
      });
  }

  private loadPreview(employeePublicId: string): void {
    this.previewLoading.set(true);
    this.previewApi
      .get(employeePublicId)
      .pipe(finalize(() => this.previewLoading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => this.preview.set(p),
        error: () => this.preview.set(null),
      });
  }
}
