import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, Subject, finalize, switchMap } from 'rxjs';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { PAYROLL_LIST_BRANCH_STORAGE_KEY, readStoredHrBranch, resolveDefaultHrBranchPublicId, writeStoredHrBranch } from '../../../core/hr/hr-branch-context';
import { PayrollRecurringItemsService, type PayrollRecurringItemDto } from '../../../core/hr/payroll-recurring-items.service';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { RouterLink } from '@angular/router';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { employeeInitials } from '../employee.util';
import { payrollItemTypeLabelKey } from '../payroll.util';

@Component({
  selector: 'app-payroll-recurring-items',
  imports: [ReactiveFormsModule, TranslatePipe, RouterLink, FormFieldFooterComponent],
  templateUrl: './payroll-recurring-items.component.html',
  styleUrls: ['../payroll-shared.scss', './payroll-recurring-items.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollRecurringItemsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly api = inject(PayrollRecurringItemsService);
  private readonly branchLookup = inject(BranchLookupService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly refresh$ = new Subject<void>();

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly rows = signal<PayrollRecurringItemDto[]>([]);
  protected readonly branchFilter = signal('');
  protected readonly branches = signal<BranchLookupItem[]>([]);
  protected readonly showForm = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly editId = signal<string | null>(null);
  protected readonly itemTypes = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly payrollItemTypeLabelKey = payrollItemTypeLabelKey;
  protected formatPayrollMoney = (amount: number) => this.currencyFormat.format(amount);

  protected readonly form = this.fb.nonNullable.group({
    employeePublicId: ['', Validators.required],
    itemType: [1, Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01)]],
    isEarning: [true],
    effectiveFrom: ['', Validators.required],
    effectiveTo: [''],
    isActive: [true],
  });

  constructor() {
    this.branchLookup.getLookup().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (list) => {
        this.branches.set(list);
        const resolved = resolveDefaultHrBranchPublicId(readStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY), null, list);
        if (resolved) {
          this.branchFilter.set(resolved);
          this.refresh$.next();
        }
      },
    });
    this.refresh$
      .pipe(
        switchMap(() => {
          const branch = this.branchFilter().trim();
          if (!branch) {
            this.rows.set([]);
            return EMPTY;
          }
          this.loading.set(true);
          return this.api.list(branch, 1, 200).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (pr) => this.rows.set(pr.items ?? []),
        error: () => this.error.set(this.i18n.translate('recurringItems.errorLoad')),
      });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected onBranchChange(value: string): void {
    this.branchFilter.set(value);
    writeStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY, value || null);
    this.refresh$.next();
  }

  protected openCreate(): void {
    this.editId.set(null);
    this.form.reset({ itemType: 1, isEarning: true, isActive: true, amount: 0 });
    this.showForm.set(true);
  }

  protected openEdit(row: PayrollRecurringItemDto): void {
    this.editId.set(row.publicId);
    this.form.patchValue({
      employeePublicId: row.employeePublicId,
      itemType: row.itemType,
      amount: row.amount,
      isEarning: row.isEarning,
      effectiveFrom: row.effectiveFrom,
      effectiveTo: row.effectiveTo ?? '',
      isActive: row.isActive,
    });
    this.showForm.set(true);
  }

  protected save(): void {
    const branch = this.branchFilter().trim();
    if (!branch || this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    const payload = {
      employeePublicId: raw.employeePublicId.trim(),
      branchPublicId: branch,
      itemType: Number(raw.itemType),
      amount: Number(raw.amount),
      isEarning: raw.isEarning,
      effectiveFrom: raw.effectiveFrom,
      effectiveTo: raw.effectiveTo.trim() || null,
      isActive: raw.isActive,
    };
    const id = this.editId();
    const done = () => {
      this.showForm.set(false);
      this.refresh$.next();
    };
    const onErr = () => this.error.set(this.i18n.translate('recurringItems.errorSave'));
    if (id) {
      this.api.update(id, payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: done, error: onErr });
    } else {
      this.api.create(payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: done, error: onErr });
    }
  }

  protected deleteRow(row: PayrollRecurringItemDto): void {
    if (!confirm(this.i18n.translate('recurringItems.confirmDelete'))) return;
    this.api.delete(row.publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.refresh$.next(),
      error: () => this.error.set(this.i18n.translate('recurringItems.errorDelete')),
    });
  }

  protected employeeName(row: PayrollRecurringItemDto): string {
    return this.lang() === 'ar' ? row.employeeNameAr : row.employeeNameEn;
  }

  protected employeeInitials(row: PayrollRecurringItemDto): string {
    return employeeInitials(this.employeeName(row));
  }

  protected branchLabel(publicId: string): string {
    const b = this.branches().find((x) => x.publicId === publicId);
    return b ? branchLookupLabel(b, this.lang()) : publicId;
  }

  protected refresh(): void {
    this.refresh$.next();
  }
}
