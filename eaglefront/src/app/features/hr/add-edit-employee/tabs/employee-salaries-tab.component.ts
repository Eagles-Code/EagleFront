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
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import {
  EMPLOYEE_CONTRACT_PERMISSIONS,
  authHasEmployeeContractPermission,
} from '../../../../core/hr/employee-contract-permissions';
import { EmployeeContractsService } from '../../../../core/hr/employee-contracts.service';
import { EmployeePayrollItemsService } from '../../../../core/hr/employee-payroll-items.service';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { ContractType, EmployeeContractListItemDto } from '../../../../core/models/employee-contract.model';
import { CONTRACT_PERMANENT } from '../../../../core/models/employee-contract.model';
import type { EmployeePayrollItemDto } from '../../../../core/models/employee-payroll-item.model';
import {
  contractTypeLabelKey,
  formatEmployeeDate,
  formatEmployeeMoney,
  payrollItemTypeLabelKey,
  payrollRunStatusLabelKey,
  resolveEmployeeContractsError,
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
  protected readonly i18n = inject(I18nService);

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly contracts = signal<EmployeeContractListItemDto[]>([]);
  protected readonly payrollItems = signal<EmployeePayrollItemDto[]>([]);
  protected readonly error = signal<string | null>(null);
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
    this.contractsApi
      .listPaged({ pageNumber: 1, pageSize: 100, employeePublicId })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.contracts.set(r.items ?? []),
        error: (err: unknown) => this.error.set(resolveEmployeeContractsError(err, this.i18n)),
      });
    this.payrollApi
      .listByEmployee(employeePublicId, { pageNumber: 1, pageSize: 50 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.payrollItems.set(r.items ?? []),
      });
  }
}
