import { createToastErrorSignal, createToastSuccessSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { PayrollDomainService } from '../../../core/hr/payroll-domain.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { PayrollCrudConfig, PayrollCrudField, PayrollCrudRow, PayrollPrimitive } from '../../../core/models/payroll-domain.model';
import { formatPayrollCrudCellValue } from '../payroll.util';
const STRUCTURE_TYPE_OPTIONS = [
  { value: 'monthly', label: 'payrollSetup.crud.wageType.monthly' },
  { value: 'hourly', label: 'payrollSetup.crud.wageType.hourly' },
  { value: 'daily', label: 'payrollSetup.crud.wageType.daily' },
];

const PAY_FREQUENCY_OPTIONS = [
  { value: 'monthly', label: 'payrollSetup.crud.payFrequency.monthly' },
  { value: 'weekly', label: 'payrollSetup.crud.payFrequency.weekly' },
  { value: 'biweekly', label: 'payrollSetup.crud.payFrequency.biweekly' },
];

export const PAYROLL_CRUD_CONFIGS: Record<string, PayrollCrudConfig> = {
  'salary-structure-types': {
    kind: 'salary-structure-types',
    title: 'payrollSetup.crud.structureTypes.title',
    description: 'payrollSetup.crud.structureTypes.description',
    endpoint: 'hr/salary-structure-types',
    columns: [
      { key: 'name', label: 'payrollSetup.crud.structureTypes.name' },
      { key: 'wageType', label: 'payrollSetup.crud.structureTypes.wageType' },
      { key: 'defaultPayFrequency', label: 'payrollSetup.crud.structureTypes.defaultPayFrequency' },
    ],
    fields: [
      { key: 'name', label: 'payrollSetup.crud.structureTypes.name', input: 'text', required: true },
      { key: 'wageType', label: 'payrollSetup.crud.structureTypes.wageType', input: 'select', required: true, options: STRUCTURE_TYPE_OPTIONS },
      { key: 'defaultPayFrequency', label: 'payrollSetup.crud.structureTypes.defaultPayFrequency', input: 'select', required: true, options: PAY_FREQUENCY_OPTIONS },
    ],
  },
  'salary-rule-categories': {
    kind: 'salary-rule-categories',
    title: 'payrollSetup.crud.categories.title',
    description: 'payrollSetup.crud.categories.description',
    endpoint: 'hr/salary-rule-categories',
    columns: [
      { key: 'code', label: 'payrollSetup.crud.categories.code' },
      { key: 'name', label: 'payrollSetup.crud.categories.name' },
      { key: 'parentCategoryName', label: 'payrollSetup.crud.categories.parentCategoryName' },
    ],
    fields: [
      { key: 'code', label: 'payrollSetup.crud.categories.code', input: 'text', required: true },
      { key: 'name', label: 'payrollSetup.crud.categories.name', input: 'text', required: true },
      {
        key: 'parentCategoryPublicId',
        label: 'payrollSetup.crud.categories.parentCategoryId',
        input: 'text',
        placeholder: 'payrollSetup.crud.categories.parentPlaceholder',
        hint: 'payrollSetup.crud.categories.parentHint',
      },
    ],
  },
  'salary-rule-parameters': {
    kind: 'salary-rule-parameters',
    title: 'payrollSetup.crud.parameters.title',
    description: 'payrollSetup.crud.parameters.description',
    endpoint: 'hr/salary-rule-parameters',
    columns: [
      { key: 'code', label: 'payrollSetup.crud.parameters.code' },
      { key: 'value', label: 'payrollSetup.crud.parameters.value', type: 'number' },
      { key: 'effectiveFrom', label: 'payrollSetup.crud.parameters.effectiveFrom', type: 'date' },
    ],
    fields: [
      { key: 'code', label: 'payrollSetup.crud.parameters.code', input: 'text', required: true },
      { key: 'value', label: 'payrollSetup.crud.parameters.value', input: 'number', required: true },
      { key: 'effectiveFrom', label: 'payrollSetup.crud.parameters.effectiveFrom', input: 'date', required: true },
    ],
  },
  'work-entry-types': {
    kind: 'work-entry-types',
    title: 'payrollSetup.crud.workEntryTypes.title',
    description: 'payrollSetup.crud.workEntryTypes.description',
    endpoint: 'hr/work-entry-types',
    columns: [
      { key: 'code', label: 'payrollSetup.crud.workEntryTypes.code' },
      { key: 'name', label: 'payrollSetup.crud.workEntryTypes.name' },
      { key: 'isPaid', label: 'payrollSetup.crud.workEntryTypes.isPaid', type: 'boolean' },
      { key: 'countsAsWorkedTime', label: 'payrollSetup.crud.workEntryTypes.countsAsWorkedTime', type: 'boolean' },
    ],
    fields: [
      { key: 'code', label: 'payrollSetup.crud.workEntryTypes.code', input: 'text', required: true },
      { key: 'name', label: 'payrollSetup.crud.workEntryTypes.name', input: 'text', required: true },
      { key: 'isPaid', label: 'payrollSetup.crud.workEntryTypes.isPaid', input: 'checkbox' },
      { key: 'countsAsWorkedTime', label: 'payrollSetup.crud.workEntryTypes.countsAsWorkedTime', input: 'checkbox' },
    ],
  },
  'payroll-other-input-types': {
    kind: 'payroll-other-input-types',
    title: 'payrollSetup.crud.otherInputTypes.title',
    description: 'payrollSetup.crud.otherInputTypes.description',
    endpoint: 'hr/payroll-other-input-types',
    columns: [
      { key: 'code', label: 'payrollSetup.crud.otherInputTypes.code' },
      { key: 'name', label: 'payrollSetup.crud.otherInputTypes.name' },
      { key: 'restrictedStructureName', label: 'payrollSetup.crud.otherInputTypes.restrictedStructureName' },
    ],
    fields: [
      { key: 'code', label: 'payrollSetup.crud.otherInputTypes.code', input: 'text', required: true },
      { key: 'name', label: 'payrollSetup.crud.otherInputTypes.name', input: 'text', required: true },
      {
        key: 'restrictedStructurePublicId',
        label: 'payrollSetup.crud.otherInputTypes.restrictedStructureId',
        input: 'text',
        placeholder: 'payrollSetup.crud.otherInputTypes.restrictedPlaceholder',
      },
    ],
  },
};

@Component({
  selector: 'app-payroll-setup-crud',
  imports: [ReactiveFormsModule, FormFieldFooterComponent, TranslatePipe,
    AppPaginationNavComponent,
  ],
  templateUrl: './payroll-setup-crud.component.html',
  styleUrls: ['../payroll-shared.scss', './payroll-setup-crud.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollSetupCrudComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PayrollDomainService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly refresh = new Subject<void>();
  private searchDebounceId?: ReturnType<typeof setTimeout>;

  protected readonly config = signal<PayrollCrudConfig>(this.resolveConfig());
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly rows = signal<PayrollCrudRow[]>([]);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = 10;
  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly editingId = signal<string | null>(null);
  protected readonly showForm = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly form = signal(this.createForm(this.config().fields));

  constructor() {
    this.route.data.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const config = this.resolveConfig();
      this.config.set(config);
      this.form.set(this.createForm(config.fields));
      this.pageIndex.set(0);
      this.reload();
    });

    this.refresh
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          return this.api
            .listCrud(this.config().endpoint, {
              pageNumber: this.pageIndex() + 1,
              pageSize: this.pageSize,
              search: this.searchQuery() || null,
            })
            .pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.rows.set(result.items);
          this.totalCount.set(result.totalCount);
          this.totalPages.set(result.totalPages);
        },
        error: (err: unknown) => this.handleError(err),
      });

    afterNextRender(() => this.reload());
    this.destroyRef.onDestroy(() => {
      if (this.searchDebounceId) clearTimeout(this.searchDebounceId);
    });
  }

  protected controlInvalid(field: PayrollCrudField): boolean {
    const control = this.form().controls[field.key];
    return !!control && control.invalid && (this.showFieldErrors() || control.touched);
  }

  protected control(field: PayrollCrudField): FormControl<PayrollPrimitive> | null {
    return this.form().controls[field.key] ?? null;
  }

  protected value(row: PayrollCrudRow, key: string): PayrollPrimitive {
    return row[key] ?? null;
  }

  protected formatValue(row: PayrollCrudRow, key: string): string {
    return formatPayrollCrudCellValue(this.i18n, key, this.value(row, key));
  }

  protected rowDepth(row: PayrollCrudRow): number {
    if (this.config().kind !== 'salary-rule-categories') return 0;
    const parent = row['parentCategoryPublicId'];
    return typeof parent === 'string' && parent.trim() ? 1 : 0;
  }

  protected onSearch(value: string): void {
    this.searchInput.set(value);
    if (this.searchDebounceId) clearTimeout(this.searchDebounceId);
    this.searchDebounceId = setTimeout(() => {
      this.searchQuery.set(value.trim());
      this.pageIndex.set(0);
      this.reload();
    }, 250);
  }

  protected goToPage(page: number): void {
    this.pageIndex.set(page);
    this.reload();
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.form.set(this.createForm(this.config().fields));
    this.showFieldErrors.set(false);
    this.showForm.set(true);
  }

  protected openEdit(row: PayrollCrudRow): void {
    this.editingId.set(String(row['publicId'] ?? ''));
    const next = this.createForm(this.config().fields);
    for (const field of this.config().fields) {
      next.controls[field.key]?.setValue(row[field.key] ?? this.defaultValue(field));
    }
    this.form.set(next);
    this.showFieldErrors.set(false);
    this.showForm.set(true);
  }

  protected cancelForm(): void {
    this.showForm.set(false);
    this.editingId.set(null);
  }

  protected save(): void {
    const form = this.form();
    if (form.invalid) {
      this.showFieldErrors.set(true);
      form.markAllAsTouched();
      return;
    }

    const payload = this.payload();
    const editId = this.editingId();
    this.saving.set(true);
    const request = editId
      ? this.api.updateCrud(this.config().endpoint, editId, payload)
      : this.api.createCrud(this.config().endpoint, payload);

    request.pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.success.set(this.i18n.translate(editId ? 'payrollSetup.common.saved' : 'payrollSetup.common.created'));
        this.showForm.set(false);
        this.editingId.set(null);
        this.reload();
      },
      error: (err: unknown) => this.handleError(err),
    });
  }

  protected deleteRow(row: PayrollCrudRow): void {
    const publicId = String(row['publicId'] ?? '');
    if (!publicId || !globalThis.confirm?.(this.i18n.translate('payrollSetup.common.deleteConfirm'))) {
      return;
    }
    this.api.deleteCrud(this.config().endpoint, publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.success.set(this.i18n.translate('payrollSetup.common.deleted'));
        this.reload();
      },
      error: (err: unknown) => this.handleError(err),
    });
  }

  private reload(): void {
    this.refresh.next();
  }

  private resolveConfig(): PayrollCrudConfig {
    const key = this.route.snapshot.data['payrollCrudKind'];
    if (typeof key === 'string' && PAYROLL_CRUD_CONFIGS[key]) {
      return PAYROLL_CRUD_CONFIGS[key];
    }
    return PAYROLL_CRUD_CONFIGS['salary-structure-types'];
  }

  private createForm(fields: PayrollCrudField[]): FormGroup<Record<string, FormControl<PayrollPrimitive>>> {
    const controls: Record<string, FormControl<PayrollPrimitive>> = {};
    for (const field of fields) {
      controls[field.key] = new FormControl<PayrollPrimitive>(this.defaultValue(field), {
        nonNullable: false,
        validators: field.required ? [Validators.required] : [],
      });
    }
    return new FormGroup(controls);
  }

  private defaultValue(field: PayrollCrudField): PayrollPrimitive {
    if (field.input === 'checkbox') return false;
    if (field.input === 'number') return 0;
    return field.options?.[0]?.value ?? '';
  }

  private payload(): PayrollCrudRow {
    const raw = this.form().getRawValue();
    const row: PayrollCrudRow = {};
    for (const field of this.config().fields) {
      const value = raw[field.key];
      if (field.input === 'number') {
        row[field.key] = typeof value === 'number' ? value : Number(value ?? 0);
      } else if (field.input === 'checkbox') {
        row[field.key] = value === true;
      } else {
        row[field.key] = typeof value === 'string' && value.trim() === '' ? null : value;
      }
    }
    return row;
  }

  private handleError(err: unknown): void {
    const message = err instanceof Error && err.message ? err.message : this.i18n.translate('payrollSetup.common.requestFailed');
    this.error.set(message);
    this.rows.set([]);
    this.totalCount.set(0);
    this.totalPages.set(0);
  }
}
