import { ToastService } from '../../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { finalize, startWith } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { AppDateInputComponent } from '../../../../core/forms';
import { FormFieldFooterComponent } from '../../../../core/forms/form-field-footer.component';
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
import { EmployeeSalaryPackageService } from '../../../../core/hr/employee-salary-package.service';
import { HrPayrollPoliciesService } from '../../../../core/hr/hr-payroll-policies.service';
import { PayrollDomainService } from '../../../../core/hr/payroll-domain.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { ContractType, EmployeeContractListItemDto } from '../../../../core/models/employee-contract.model';
import { CONTRACT_PERMANENT } from '../../../../core/models/employee-contract.model';
import type { EmployeePayrollItemDto } from '../../../../core/models/employee-payroll-item.model';
import type { HealthInsuranceMode } from '../../../../core/models/hr-settings.model';
import type { SalaryStructureListItemDto } from '../../../../core/models/payroll-domain.model';
import type { EmployeeSalaryPackageDto } from '../../../../core/models/salary-package.model';
import {
  contractTypeLabelKey,
  formatEmployeeDate,
  formatEmployeeMoney,
  payrollRunStatusLabelKey,
  resolveEmployeeContractsError,
  resolveEmployeeFormError,
} from '../../employee.util';

@Component({
  selector: 'app-employee-salaries-tab',
  imports: [RouterLink, TranslatePipe, ReactiveFormsModule, FormFieldFooterComponent, AppDateInputComponent],
  templateUrl: './employee-salaries-tab.component.html',
  styleUrls: ['./employee-salaries-tab.component.scss', '../../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeSalariesTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  readonly employeePublicId = input.required<string>();
  /** Emitted when employee salary/insurance fields change via package or contract CRUD. */
  readonly salaryDataChanged = output<void>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly contractsApi = inject(EmployeeContractsService);
  private readonly payrollApi = inject(EmployeePayrollItemsService);
  private readonly packageApi = inject(EmployeeSalaryPackageService);
  private readonly policiesApi = inject(HrPayrollPoliciesService);
  private readonly payrollDomainApi = inject(PayrollDomainService);
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly savingPackage = signal(false);
  protected readonly contracts = signal<EmployeeContractListItemDto[]>([]);
  protected readonly payrollItems = signal<EmployeePayrollItemDto[]>([]);
  protected readonly salaryPackage = signal<EmployeeSalaryPackageDto | null>(null);
  protected readonly salaryStructures = signal<SalaryStructureListItemDto[]>([]);
  protected readonly healthInsuranceMode = signal<HealthInsuranceMode>(2);
  protected readonly showForm = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly showFieldErrors = signal(false);

  protected readonly contractTypeLabelKey = contractTypeLabelKey;
  protected readonly payrollRunStatusLabelKey = payrollRunStatusLabelKey;
  protected readonly formatEmployeeDate = formatEmployeeDate;
  protected readonly formatEmployeeMoney = formatEmployeeMoney;

  protected readonly salaryPackageForm = this.fb.nonNullable.group({
    basicSalary: [0, [Validators.required, Validators.min(0)]],
    housingAllowance: [0, Validators.min(0)],
    transportationAllowance: [0, Validators.min(0)],
    insurableSalary: [null as number | null, Validators.min(0)],
    isSocialInsuranceEnrolled: [true],
    socialInsuranceOverridePct: [null as number | null, Validators.min(0)],
    isHealthInsuranceEnrolled: [true],
    healthInsuranceOverrideAmount: [null as number | null, Validators.min(0)],
    healthInsuranceOverridePct: [null as number | null, Validators.min(0)],
  });

  protected readonly form = this.fb.nonNullable.group({
    contractType: [CONTRACT_PERMANENT as ContractType, Validators.required],
    startDate: ['', Validators.required],
    endDate: [''],
    salaryStructurePublicId: [''],
    basicSalary: [0, [Validators.required, Validators.min(0)]],
    housingAllowance: [0, Validators.min(0)],
    transportationAllowance: [0, Validators.min(0)],
    isActive: [true],
  });

  protected readonly startDateValue = toSignal(
    this.form.controls.startDate.valueChanges.pipe(startWith(this.form.controls.startDate.value)),
    { initialValue: this.form.controls.startDate.value },
  );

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

  protected canEditPackage(): boolean {
    return authHasEmployeePermission(this.auth, EMPLOYEE_PERMISSIONS.edit);
  }

  protected isHealthPercentageMode(): boolean {
    return this.healthInsuranceMode() === 1;
  }

  protected saveSalaryPackage(): void {
    if (!this.canEditPackage() || this.salaryPackageForm.invalid) {
      this.showFieldErrors.set(true);
      this.salaryPackageForm.markAllAsTouched();
      return;
    }
    const pid = this.employeePublicId();
    const raw = this.salaryPackageForm.getRawValue();
    const hadContract = !!this.salaryPackage()?.activeContractPublicId;
    const payload = {
      basicSalary: Number(raw.basicSalary),
      housingAllowance: Number(raw.housingAllowance) || 0,
      transportationAllowance: Number(raw.transportationAllowance) || 0,
      insurableSalary: raw.insurableSalary ?? null,
      isSocialInsuranceEnrolled: !!raw.isSocialInsuranceEnrolled,
      socialInsuranceOverridePct: raw.socialInsuranceOverridePct ?? null,
      isHealthInsuranceEnrolled: !!raw.isHealthInsuranceEnrolled,
      healthInsuranceOverrideAmount: raw.healthInsuranceOverrideAmount ?? null,
      healthInsuranceOverridePct: raw.healthInsuranceOverridePct ?? null,
    };

    this.savingPackage.set(true);
    this.packageApi
      .upsert(pid, payload)
      .pipe(finalize(() => this.savingPackage.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pkg) => {
          this.applyPackage(pkg);
          let msg = this.i18n.translate('employeeSalaryPackage.saved');
          if (!hadContract && pkg.activeContractPublicId) {
            msg += ` ${this.i18n.translate('employeeSalaryPackage.autoContractCreated')}`;
          }
          this.toast.success(msg);
          this.reloadContracts(pid);
          this.salaryDataChanged.emit();
        },
        error: (err: unknown) => this.error.set(resolveEmployeeFormError(err, this.i18n)),
      });
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.form.reset({
      contractType: CONTRACT_PERMANENT,
      startDate: '',
      endDate: '',
      salaryStructurePublicId: '',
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
            salaryStructurePublicId: d.salaryStructurePublicId ?? '',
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
      this.showFieldErrors.set(true);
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
      salaryStructurePublicId: raw.salaryStructurePublicId.trim() || null,
      basicSalary: Number(raw.basicSalary),
      housingAllowance: raw.housingAllowance ? Number(raw.housingAllowance) : null,
      transportationAllowance: raw.transportationAllowance ? Number(raw.transportationAllowance) : null,
    };

    this.saving.set(true);
    const editId = this.editingId();
    const onDone = {
      next: () => {
        this.showForm.set(false);
        this.editingId.set(null);
        this.reload(pid);
        this.salaryDataChanged.emit();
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
        next: () => {
          this.reload(this.employeePublicId());
          this.salaryDataChanged.emit();
        },
        error: (err: unknown) => this.error.set(resolveEmployeeContractsError(err, this.i18n)),
      });
  }

  private reload(employeePublicId: string): void {
    this.loading.set(true);
    forkJoin({
      contracts: this.contractsApi.listPaged({ pageNumber: 1, pageSize: 100, employeePublicId }),
      package: this.packageApi.get(employeePublicId),
      policies: this.policiesApi.get(),
      salaryStructures: this.payrollDomainApi.listSalaryStructures({ pageNumber: 1, pageSize: 200 }),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ contracts, package: pkg, policies, salaryStructures }) => {
          this.contracts.set(contracts.items ?? []);
          this.applyPackage(pkg);
          this.healthInsuranceMode.set(policies.healthInsuranceMode);
          this.salaryStructures.set(salaryStructures.items ?? []);
        },
        error: (err: unknown) => this.error.set(resolveEmployeeFormError(err, this.i18n)),
      });

    this.payrollApi
      .listByEmployee(employeePublicId, { pageNumber: 1, pageSize: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.payrollItems.set(r.items ?? []),
      });
  }

  private reloadContracts(employeePublicId: string): void {
    this.contractsApi
      .listPaged({ pageNumber: 1, pageSize: 100, employeePublicId })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.contracts.set(r.items ?? []),
      });
  }

  private applyPackage(pkg: EmployeeSalaryPackageDto): void {
    this.salaryPackage.set(pkg);
    this.salaryPackageForm.patchValue({
      basicSalary: pkg.basicSalary,
      housingAllowance: pkg.housingAllowance,
      transportationAllowance: pkg.transportationAllowance,
      insurableSalary: pkg.insurableSalary,
      isSocialInsuranceEnrolled: pkg.isSocialInsuranceEnrolled,
      socialInsuranceOverridePct: pkg.socialInsuranceOverridePct,
      isHealthInsuranceEnrolled: pkg.isHealthInsuranceEnrolled,
      healthInsuranceOverrideAmount: pkg.healthInsuranceOverrideAmount,
      healthInsuranceOverridePct: pkg.healthInsuranceOverridePct,
    });
  }
}
