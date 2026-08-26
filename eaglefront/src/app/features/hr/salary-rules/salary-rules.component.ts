import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { AppPaginationNavComponent } from '../../../core/ui/app-pagination-nav.component';
import { ChangeDetectionStrategy, Component, DestroyRef, afterNextRender, computed, inject, signal } from '@angular/core';
import { ToastService } from '../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EMPTY, Subject, forkJoin } from 'rxjs';
import { finalize, switchMap } from 'rxjs/operators';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { PayrollDomainService } from '../../../core/hr/payroll-domain.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  PayrollCrudRow,
  SalaryRuleAmountType,
  SalaryRuleConditionType,
  SalaryRuleDto,
  SalaryRuleUpsertPayload,
  SalaryStructureListItemDto,
} from '../../../core/models/payroll-domain.model';
import { translateSalaryRuleAmountType, translateSalaryRuleConditionType } from '../payroll.util';

type RuleTab = 'general' | 'condition' | 'amount' | 'accounting' | 'payslip';

@Component({
  selector: 'app-salary-rules',
  imports: [ReactiveFormsModule, FormFieldFooterComponent, TranslatePipe,
    AppPaginationNavComponent,
  ],
  templateUrl: './salary-rules.component.html',
  styleUrls: ['../payroll-shared.scss', './salary-rules.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalaryRulesComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly api = inject(PayrollDomainService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly refresh = new Subject<void>();

  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly rows = signal<SalaryRuleDto[]>([]);
  protected readonly categories = signal<PayrollCrudRow[]>([]);
  protected readonly structures = signal<SalaryStructureListItemDto[]>([]);
  protected readonly totalPages = signal(0);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = 10;
  protected readonly showForm = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly activeTab = signal<RuleTab>('general');
  protected readonly showFieldErrors = signal(false);
  protected readonly validationIssues = signal<string[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    salaryStructurePublicId: [''],
    sequence: [10, [Validators.required, Validators.min(0)]],
    code: ['', Validators.required],
    name: ['', Validators.required],
    categoryPublicId: ['', Validators.required],
    conditionType: ['always' as SalaryRuleConditionType, Validators.required],
    conditionExpression: [''],
    amountType: ['fixed' as SalaryRuleAmountType, Validators.required],
    fixedAmount: [0],
    percentage: [0],
    amountExpression: [''],
    debitAccountPublicId: [''],
    creditAccountPublicId: [''],
    appearsOnPayslip: [true],
  });

  protected conditionTypeLabel(type: SalaryRuleConditionType): string {
    return translateSalaryRuleConditionType(this.i18n, type);
  }

  protected amountTypeLabel(type: SalaryRuleAmountType): string {
    return translateSalaryRuleAmountType(this.i18n, type);
  }

  protected readonly tabs: { id: RuleTab; label: string }[] = [
    { id: 'general', label: 'payrollSetup.rules.tabGeneral' },
    { id: 'condition', label: 'payrollSetup.rules.tabCondition' },
    { id: 'amount', label: 'payrollSetup.rules.tabAmount' },
    { id: 'accounting', label: 'payrollSetup.rules.tabAccounting' },
    { id: 'payslip', label: 'payrollSetup.rules.tabPayslip' },
  ];

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.syncRuleValidation());

    this.refresh
      .pipe(
        switchMap(() => {
          this.loading.set(true);
          return forkJoin({
            rules: this.api.listSalaryRules({ pageNumber: this.pageIndex() + 1, pageSize: this.pageSize }),
            categories: this.api.listCrud('hr/salary-rule-categories', { pageNumber: 1, pageSize: 200 }),
            structures: this.api.listSalaryStructures({ pageNumber: 1, pageSize: 200 }),
          }).pipe(finalize(() => this.loading.set(false)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: ({ rules, categories, structures }) => {
          this.rows.set(rules.items);
          this.totalPages.set(rules.totalPages);
          this.categories.set(categories.items);
          this.structures.set(structures.items);
        },
        error: (err: unknown) => this.handleError(err),
      });

    afterNextRender(() => this.reload());
  }

  protected rowId(row: PayrollCrudRow): string {
    const id = row['publicId'];
    return typeof id === 'string' ? id : '';
  }

  protected rowName(row: PayrollCrudRow): string {
    const code = row['code'];
    const name = row['name'];
    const codeText = typeof code === 'string' && code ? `${code} - ` : '';
    return `${codeText}${typeof name === 'string' ? name : this.rowId(row)}`;
  }

  protected rulePreview(): string {
    const raw = this.form.getRawValue();
    const condition =
      raw.conditionType === 'always'
        ? this.i18n.translate('payrollSetup.rules.previewAlways')
        : raw.conditionExpression.trim() ||
          `${translateSalaryRuleConditionType(this.i18n, raw.conditionType)} ${this.i18n.translate('payrollSetup.rules.previewCondition')}`;
    const amount =
      raw.amountType === 'fixed'
        ? `${Number(raw.fixedAmount).toLocaleString()} ${this.i18n.translate('payrollSetup.rules.previewFixed')}`
        : raw.amountType === 'percentage'
          ? `${Number(raw.percentage).toLocaleString()}%`
          : raw.amountExpression.trim() || this.i18n.translate('payrollSetup.rules.previewExpressionAmount');
    return `${raw.code.trim() || 'RULE'}: ${condition} -> ${amount}`;
  }

  protected syncRuleValidation(): void {
    this.validationIssues.set(this.collectValidationIssues());
  }

  protected openCreate(): void {
    this.editingId.set(null);
    this.activeTab.set('general');
    this.showFieldErrors.set(false);
    this.form.reset({
      salaryStructurePublicId: '',
      sequence: 10,
      code: '',
      name: '',
      categoryPublicId: '',
      conditionType: 'always',
      conditionExpression: '',
      amountType: 'fixed',
      fixedAmount: 0,
      percentage: 0,
      amountExpression: '',
      debitAccountPublicId: '',
      creditAccountPublicId: '',
      appearsOnPayslip: true,
    });
    this.showForm.set(true);
  }

  protected openEdit(row: SalaryRuleDto): void {
    this.editingId.set(row.publicId);
    this.activeTab.set('general');
    this.showFieldErrors.set(false);
    this.form.reset({
      salaryStructurePublicId: row.salaryStructurePublicId ?? '',
      sequence: row.sequence,
      code: row.code,
      name: row.name,
      categoryPublicId: row.categoryPublicId,
      conditionType: row.conditionType,
      conditionExpression: row.conditionExpression ?? '',
      amountType: row.amountType,
      fixedAmount: row.fixedAmount ?? 0,
      percentage: row.percentage ?? 0,
      amountExpression: row.amountExpression ?? '',
      debitAccountPublicId: row.debitAccountPublicId ?? '',
      creditAccountPublicId: row.creditAccountPublicId ?? '',
      appearsOnPayslip: row.appearsOnPayslip,
    });
    this.showForm.set(true);
  }

  protected cancelForm(): void {
    this.showForm.set(false);
    this.editingId.set(null);
  }

  protected save(): void {
    const issues = this.collectValidationIssues();
    this.validationIssues.set(issues);
    if (this.form.invalid || issues.length > 0) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      if (issues.length > 0) {
        this.activeTab.set(issues.some((issue) => issue.includes('issueConditionExpression')) ? 'condition' : 'amount');
      }
      return;
    }

    const payload = this.payload();
    const editId = this.editingId();
    const request = editId ? this.api.updateSalaryRule(editId, payload) : this.api.createSalaryRule(payload);
    this.saving.set(true);
    request.pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.success.set(this.i18n.translate('payrollSetup.rules.saved'));
        this.showForm.set(false);
        this.editingId.set(null);
        this.reload();
      },
      error: (err: unknown) => this.handleError(err),
    });
  }

  protected deleteRow(row: SalaryRuleDto): void {
    if (!globalThis.confirm?.(this.i18n.translate('payrollSetup.rules.deleteConfirm'))) return;
    this.api.deleteSalaryRule(row.publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.success.set(this.i18n.translate('payrollSetup.rules.deleted'));
        this.reload();
      },
      error: (err: unknown) => this.handleError(err),
    });
  }

  protected goToPage(page: number): void {
    this.pageIndex.set(page);
    this.reload();
  }

  private payload(): SalaryRuleUpsertPayload {
    const raw = this.form.getRawValue();
    const amountType = raw.amountType;
    const conditionType = raw.conditionType;
    return {
      salaryStructurePublicId: raw.salaryStructurePublicId.trim() || null,
      sequence: Number(raw.sequence),
      code: raw.code.trim(),
      name: raw.name.trim(),
      categoryPublicId: raw.categoryPublicId,
      conditionType,
      conditionExpression: conditionType === 'expression' ? raw.conditionExpression.trim() || null : null,
      amountType,
      fixedAmount: amountType === 'fixed' ? Number(raw.fixedAmount) : null,
      percentage: amountType === 'percentage' ? Number(raw.percentage) : null,
      amountExpression: amountType === 'expression' ? raw.amountExpression.trim() || null : null,
      debitAccountPublicId: raw.debitAccountPublicId.trim() || null,
      creditAccountPublicId: raw.creditAccountPublicId.trim() || null,
      appearsOnPayslip: raw.appearsOnPayslip,
    };
  }

  private collectValidationIssues(): string[] {
    const raw = this.form.getRawValue();
    const issues: string[] = [];
    if (raw.conditionType === 'expression' && !raw.conditionExpression.trim()) {
      issues.push('payrollSetup.rules.issueConditionExpression');
    }
    if (raw.amountType === 'fixed' && !Number.isFinite(Number(raw.fixedAmount))) {
      issues.push('payrollSetup.rules.issueFixedAmount');
    }
    if (raw.amountType === 'percentage') {
      const percentage = Number(raw.percentage);
      if (!Number.isFinite(percentage) || percentage <= 0) {
        issues.push('payrollSetup.rules.issuePercentage');
      }
    }
    if (raw.amountType === 'expression' && !raw.amountExpression.trim()) {
      issues.push('payrollSetup.rules.issueAmountExpression');
    }
    return issues;
  }

  private reload(): void {
    this.refresh.next();
  }

  private handleError(err: unknown): typeof EMPTY {
    const message = err instanceof Error && err.message ? err.message : this.i18n.translate('payrollSetup.common.requestFailed');
    this.error.set(message);
    return EMPTY;
  }
}
