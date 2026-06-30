import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { CostCentersService } from '../../../core/accounting/cost-centers.service';
import { EmployeesService } from '../../../core/hr/employees.service';
import { PayrollRunsService } from '../../../core/hr/payroll-runs.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { CostCenterLookupDto } from '../../../core/models/cost-center.model';
import type { EmployeeLookupItemDto } from '../../../core/models/employee.model';
import type { PayrollItemListItemDto, PayrollItemType } from '../../../core/models/payroll-run.model';
import { payrollItemTypeLabelKey, resolvePayrollError } from '../payroll.util';

@Component({
  selector: 'app-payroll-item-form-modal',
  imports: [ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent],
  templateUrl: './payroll-item-form-modal.component.html',
  styleUrls: ['../payroll-shared.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollItemFormModalComponent {
  readonly runPublicId = input.required<string>();
  readonly branchPublicId = input.required<string>();
  readonly editItem = input<PayrollItemListItemDto | null>(null);
  readonly closed = output<void>();
  readonly saved = output<void>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly employeesApi = inject(EmployeesService);
  private readonly payrollApi = inject(PayrollRunsService);
  private readonly costCentersApi = inject(CostCentersService);
  protected readonly i18n = inject(I18nService);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly showFieldErrors = signal(false);
  protected readonly employees = signal<EmployeeLookupItemDto[]>([]);
  protected readonly costCenterOptions = signal<CostCenterLookupDto[]>([]);

  protected readonly payrollItemTypeLabelKey = payrollItemTypeLabelKey;

  protected readonly itemTypes: PayrollItemType[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  protected readonly form = this.fb.nonNullable.group({
    employeePublicId: ['', Validators.required],
    itemType: [1 as PayrollItemType, Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    isEarning: [true],
    notes: [''],
    costCenterPublicId: [''],
  });

  constructor() {
    effect(() => {
      const item = this.editItem();
      if (item) {
        this.form.patchValue({
          employeePublicId: item.employeePublicId,
          itemType: item.itemType,
          amount: item.amount,
          isEarning: item.isEarning,
          notes: item.notes ?? '',
          costCenterPublicId: item.costCenterPublicId ?? '',
        });
      } else {
        this.form.reset({
          employeePublicId: '',
          itemType: 1,
          amount: 0,
          isEarning: true,
          notes: '',
          costCenterPublicId: '',
        });
      }
    });

    this.costCentersApi
      .lookup()
      .pipe(
        catchError(() => of([] as CostCenterLookupDto[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((list) => this.costCenterOptions.set(list));

    effect(() => {
      const branchId = this.branchPublicId();
      if (!branchId) {
        this.employees.set([]);
        return;
      }
      this.employeesApi
        .lookup(branchId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (list) => this.employees.set(list),
          error: () => this.employees.set([]),
        });
    });

    this.form.controls.itemType.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((type) => {
      const isDeduction = type === 5 || type === 6 || type === 7 || type === 8 || type === 9 || type === 10;
      this.form.controls.isEarning.setValue(!isDeduction, { emitEvent: false });
    });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected employeeLabel(e: EmployeeLookupItemDto): string {
    const name = this.lang() === 'en' ? e.displayNameEn : e.displayNameAr;
    return `${e.employeeCode} — ${name}`;
  }

  protected isEdit(): boolean {
    return this.editItem() !== null;
  }

  protected close(): void {
    this.closed.emit();
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const body = {
      employeePublicId: raw.employeePublicId,
      itemType: Number(raw.itemType) as PayrollItemType,
      amount: Number(raw.amount),
      isEarning: raw.isEarning,
      notes: raw.notes.trim() || null,
      costCenterPublicId: raw.costCenterPublicId?.trim() || null,
    };
    this.saving.set(true);
    this.error.set(null);
    const edit = this.editItem();
    const req = edit
      ? this.payrollApi.updateItem(edit.publicId, body)
      : this.payrollApi.addItem(this.runPublicId(), body);
    req.pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.saved.emit(),
      error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
    });
  }
}
