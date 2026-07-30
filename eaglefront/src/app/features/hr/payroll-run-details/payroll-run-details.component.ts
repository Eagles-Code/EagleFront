import { createToastSuccessSignal, createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { PAYROLL_LIST_BRANCH_STORAGE_KEY, writeStoredHrBranch } from '../../../core/hr/hr-branch-context';
import { PayrollDomainService } from '../../../core/hr/payroll-domain.service';
import { PAYROLL_PERMISSIONS, authHasPayrollPermission } from '../../../core/hr/payroll-permissions';
import { authHasModuleApprovePermission } from '../../../core/permissions/document-action-permissions';
import { PayrollRunsService } from '../../../core/hr/payroll-runs.service';
import { hrPayrollAppPath } from '../payroll.routes';
import { HrBentoCardComponent } from '../design/hr-bento-card/hr-bento-card.component';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type {
  PayrollRuleItemDto,
  PayrollRuleItemsByEmployeeDto,
  WorkEntryDto,
} from '../../../core/models/payroll-domain.model';
import type { PayrollRunDetailDto } from '../../../core/models/payroll-run.model';
import {
  PAYROLL_RUN_CANCELLED,
  PAYROLL_RUN_COMPLETED,
  PAYROLL_RUN_DRAFT,
} from '../../../core/models/payroll-run.model';
import { PayrollPayModalComponent } from '../payroll-pay-modal/payroll-pay-modal.component';
import {
  formatPayrollDate,
  payrollRunStatusBadgeClass,
  payrollRunStatusLabelKey,
  resolvePayrollError,
} from '../payroll.util';

@Component({
  selector: 'app-payroll-run-details',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    TranslatePipe,
    HrBentoCardComponent,
    PayrollPayModalComponent,
    FormFieldFooterComponent,
  ],
  templateUrl: './payroll-run-details.component.html',
  styleUrls: ['../payroll-shared.scss', './payroll-run-details.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollRunDetailsComponent {
  protected readonly success = createToastSuccessSignal();
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PayrollRunsService);
  private readonly domainApi = inject(PayrollDomainService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);  protected readonly detail = signal<PayrollRunDetailDto | null>(null);
  protected readonly items = signal<PayrollRuleItemDto[]>([]);
  protected readonly byEmployee = signal<PayrollRuleItemsByEmployeeDto[]>([]);
  protected readonly workEntries = signal<WorkEntryDto[]>([]);
  protected readonly hrPayrollAppPath = hrPayrollAppPath;
  protected readonly showPayModal = signal(false);
  protected readonly editDraft = signal(false);
  protected readonly showFieldErrors = signal(false);

  protected readonly payrollRunStatusLabelKey = payrollRunStatusLabelKey;
  protected readonly payrollRunStatusBadgeClass = payrollRunStatusBadgeClass;
  protected readonly formatPayrollDate = formatPayrollDate;
  protected formatPayrollMoney = (amount: number) => this.currencyFormat.format(amount);
  protected formatPayrollCount = (count: number) => String(count);
  protected formatPayrollDays = (days: number | null | undefined) =>
    days != null && days > 0 ? String(days) : this.i18n.translate('payrollSetup.common.emptyValue');
  protected payrollCurrencySuffix = (): string => this.currencyFormat.currencySuffix();
  protected readonly totals = computed(() => {
    const employees = this.byEmployee();
    return {
      earnings: employees.reduce((sum, row) => sum + row.totalEarnings, 0),
      deductions: employees.reduce((sum, row) => sum + row.totalDeductions, 0),
      net: employees.reduce((sum, row) => sum + row.netPay, 0),
      lineCount: this.items().length,
    };
  });
  protected readonly employeeCount = computed(() => this.byEmployee().length);
  protected readonly conflictCount = computed(() => this.workEntries().filter((row) => row.state === 'conflict').length);
  protected readonly generationWarnings = computed(() => {
    this.i18n.lang();
    const warnings: string[] = [];
    const conflicts = this.conflictCount();
    if (conflicts > 0) {
      warnings.push(
        conflicts === 1
          ? this.i18n.translate('payrollSetup.runDetails.warnConflictsOne')
          : this.i18n.translate('payrollSetup.runDetails.warnConflictsMany', { count: conflicts }),
      );
    }
    if (this.workEntries().length === 0) {
      warnings.push(this.i18n.translate('payrollSetup.runDetails.warnNoWorkEntries'));
    }
    if (this.items().length === 0) {
      warnings.push(this.i18n.translate('payrollSetup.runDetails.warnNoLines'));
    }
    return warnings;
  });

  protected readonly draftForm = this.fb.nonNullable.group({
    periodStart: ['', Validators.required],
    periodEnd: ['', Validators.required],
    notes: [''],
  });

  constructor() {
    effect(() => {
      if (!this.hasViewPermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('payrollDetails.noPermission'), 'payroll-run-details-perm-0');
      }
    });

    afterNextRender(() => this.ensureUserThenLoad());
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load());
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected hasViewPermission(): boolean {
    return authHasPayrollPermission(this.auth, PAYROLL_PERMISSIONS.view);
  }

  protected hasEditPermission(): boolean {
    return authHasPayrollPermission(this.auth, PAYROLL_PERMISSIONS.edit);
  }

  protected hasDeletePermission(): boolean {
    return authHasPayrollPermission(this.auth, PAYROLL_PERMISSIONS.delete);
  }

  protected isDraft(): boolean {
    return this.detail()?.status === PAYROLL_RUN_DRAFT;
  }

  protected isCompleted(): boolean {
    return this.detail()?.status === PAYROLL_RUN_COMPLETED;
  }

  protected isCancelled(): boolean {
    return this.detail()?.status === PAYROLL_RUN_CANCELLED;
  }

  protected canRunWorkflow(): boolean {
    return this.hasEditPermission() && this.isDraft() && !this.actionBusy();
  }

  protected canComplete(): boolean {
    return (
      authHasModuleApprovePermission(this.auth, 'hr.payroll') &&
      this.isDraft() &&
      this.items().length > 0 &&
      this.conflictCount() === 0 &&
      !this.actionBusy()
    );
  }

  protected canPay(): boolean {
    return this.hasEditPermission() && this.isCompleted() && !this.actionBusy();
  }

  protected canCancel(): boolean {
    return this.hasEditPermission() && (this.isDraft() || this.isCompleted()) && !this.actionBusy();
  }

  protected canDeleteRun(): boolean {
    return this.hasDeletePermission() && this.isDraft() && !this.actionBusy();
  }

  protected back(): void {
    void this.router.navigateByUrl(hrPayrollAppPath('runs'));
  }

  protected workEntriesReviewQuery(d: PayrollRunDetailDto): Record<string, string> {
    const query: Record<string, string> = {
      run: d.publicId,
      from: d.periodStart,
      to: d.periodEnd,
    };
    if (d.branchPublicId?.trim()) {
      query['branch'] = d.branchPublicId.trim();
    }
    return query;
  }

  protected canGeneratePayroll(): boolean {
    return this.canRunWorkflow() && this.conflictCount() === 0 && this.workEntries().length > 0;
  }

  protected employeeDisplayName(row: PayrollRuleItemsByEmployeeDto): string {
    const ar = row.employeeNameAr?.trim();
    const en = row.employeeNameEn?.trim();
    if (this.lang() === 'ar') {
      return ar || en || row.employeeCode;
    }
    return en || ar || row.employeeCode;
  }

  protected itemEmployeeLabel(row: PayrollRuleItemDto): string {
    const match = this.byEmployee().find((employee) => employee.employeePublicId === row.employeePublicId);
    if (match) {
      return this.employeeDisplayName(match);
    }
    return row.employeeCode;
  }

  protected ruleLabel(row: PayrollRuleItemDto): string {
    const code = row.ruleCode?.trim();
    if (!code) {
      return row.ruleName?.trim() || '—';
    }
    const key = `payrollSetup.runDetails.ruleCodes.${code}`;
    const translated = this.i18n.translate(key);
    if (translated !== key) {
      return translated;
    }
    return row.ruleName?.trim() || code;
  }

  protected categoryLabel(row: PayrollRuleItemDto): string {
    const code = row.categoryCode?.trim();
    if (code) {
      const key = `payrollSetup.runDetails.categoryCodes.${code}`;
      const translated = this.i18n.translate(key);
      if (translated !== key) {
        return translated;
      }
    }
    return row.categoryName?.trim() || row.categoryCode?.trim() || '—';
  }

  protected employeeInitials(row: PayrollRuleItemsByEmployeeDto): string {
    const parts = this.employeeDisplayName(row).split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : this.employeeDisplayName(row).slice(0, 2);
  }

  protected openPayslip(employeePublicId: string): void {
    const d = this.detail();
    if (!d) return;
    void this.router.navigateByUrl(hrPayrollAppPath(`runs/${d.publicId}/payslip/${employeePublicId}`));
  }

  protected startEditDraft(): void {
    const d = this.detail();
    if (!d) {
      return;
    }
    this.draftForm.patchValue({
      periodStart: d.periodStart,
      periodEnd: d.periodEnd,
      notes: d.notes ?? '',
    });
    this.editDraft.set(true);
  }

  protected cancelEditDraft(): void {
    this.editDraft.set(false);
  }

  protected saveDraft(): void {
    const d = this.detail();
    if (!d || this.draftForm.invalid) {
      this.showFieldErrors.set(true);
      this.draftForm.markAllAsTouched();
      return;
    }
    const raw = this.draftForm.getRawValue();
    this.actionBusy.set(true);
    this.api
      .updateDraft(d.publicId, {
        periodStart: raw.periodStart,
        periodEnd: raw.periodEnd,
        notes: raw.notes.trim() || null,
      })
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.editDraft.set(false);
          this.success.set(this.i18n.translate('payrollDetails.saveDraftSuccess'));
          this.load();
        },
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }

  protected generateWorkEntries(): void {
    const d = this.detail();
    if (!d || !this.canRunWorkflow() || !confirm(this.i18n.translate('payrollSetup.runDetails.confirmGenerateWorkEntries'))) {
      return;
    }
    this.actionBusy.set(true);
    this.domainApi
      .generateWorkEntries(d.publicId)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('payrollSetup.runDetails.workEntriesGenerated'));
          this.loadItems();
        },
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }

  protected generatePayroll(): void {
    const d = this.detail();
    if (!d || !this.canGeneratePayroll() || !confirm(this.i18n.translate('payrollSetup.runDetails.confirmGeneratePayroll'))) {
      return;
    }
    this.actionBusy.set(true);
    this.domainApi
      .generatePayroll(d.publicId)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('payrollSetup.runDetails.payrollGenerated'));
          this.load();
        },
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }

  protected completeRun(): void {
    const d = this.detail();
    if (!d || !confirm(this.i18n.translate('payrollDetails.confirmComplete'))) {
      return;
    }
    this.actionBusy.set(true);
    this.api
      .complete(d.publicId)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('payrollDetails.completeSuccess'));
          this.load();
        },
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }

  protected cancelRun(): void {
    const d = this.detail();
    if (!d || !confirm(this.i18n.translate('payrollDetails.confirmCancel'))) {
      return;
    }
    this.actionBusy.set(true);
    this.api
      .cancel(d.publicId)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.success.set(this.i18n.translate('payrollDetails.cancelSuccess'));
          this.load();
        },
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }

  protected deleteRun(): void {
    const d = this.detail();
    if (!d || !confirm(this.i18n.translate('payrollDetails.confirmDeleteRun'))) {
      return;
    }
    this.actionBusy.set(true);
    this.api
      .delete(d.publicId)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl(hrPayrollAppPath('runs')),
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }

  protected openPayModal(): void {
    this.showPayModal.set(true);
  }

  protected closePayModal(): void {
    this.showPayModal.set(false);
  }

  protected onPaid(): void {
    this.closePayModal();
    this.success.set(this.i18n.translate('payrollDetails.paySuccess'));
    this.load();
  }

  private ensureUserThenLoad(): void {
    this.auth
      .loadCurrentUser()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.load(), error: () => this.load() });
  }

  private load(): void {
    const pid = this.route.snapshot.paramMap.get('publicId');
    if (!pid || !this.hasViewPermission()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);    forkJoin({
      detail: this.api.getByPublicId(pid),
      items: this.domainApi.listPayrollRuleItems(pid, { pageNumber: 1, pageSize: 500 }),
      byEmployee: this.domainApi.listPayrollRuleItemsByEmployee(pid),
      workEntries: this.domainApi.listWorkEntries({
        pageNumber: 1,
        pageSize: 500,
        payrollRunPublicId: pid,
        periodStart: null,
        periodEnd: null,
      }),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, items, byEmployee, workEntries }) => {
          this.detail.set(detail);
          this.items.set(items.items ?? []);
          this.byEmployee.set(byEmployee);
          this.workEntries.set(workEntries.items ?? []);
          if (detail.branchPublicId?.trim()) {
            writeStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY, detail.branchPublicId);
          }
        },
        error: (err: unknown) => {
          this.detail.set(null);
          this.items.set([]);
          this.byEmployee.set([]);
          this.workEntries.set([]);
          this.error.set(resolvePayrollError(err, this.i18n));
        },
      });
  }

  private loadItems(): void {
    const d = this.detail();
    if (!d) {
      return;
    }
    forkJoin({
      items: this.domainApi.listPayrollRuleItems(d.publicId, { pageNumber: 1, pageSize: 500 }),
      byEmployee: this.domainApi.listPayrollRuleItemsByEmployee(d.publicId),
      workEntries: this.domainApi.listWorkEntries({
        pageNumber: 1,
        pageSize: 500,
        branchPublicId: d.branchPublicId ?? null,
        payrollRunPublicId: d.publicId,
        periodStart: null,
        periodEnd: null,
      }),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ items, byEmployee, workEntries }) => {
          this.items.set(items.items ?? []);
          this.byEmployee.set(byEmployee);
          this.workEntries.set(workEntries.items ?? []);
        },
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }
}
