import { createTransientMessageSignal } from '../../../core/ui/transient-message.util';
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
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { PAYROLL_LIST_BRANCH_STORAGE_KEY, writeStoredHrBranch } from '../../../core/hr/hr-branch-context';
import { PAYROLL_PERMISSIONS, authHasPayrollPermission } from '../../../core/hr/payroll-permissions';
import { authHasModuleApprovePermission } from '../../../core/permissions/document-action-permissions';
import { PayrollRunsService, type PayrollItemsByEmployeeDto } from '../../../core/hr/payroll-runs.service';
import { hrPayrollAppPath } from '../payroll.routes';
import { HrBentoCardComponent } from '../design/hr-bento-card/hr-bento-card.component';
import { CurrencyFormatService } from '../../../core/currency/currency-format.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { PayrollItemListItemDto, PayrollRunDetailDto } from '../../../core/models/payroll-run.model';
import {
  PAYROLL_RUN_CANCELLED,
  PAYROLL_RUN_COMPLETED,
  PAYROLL_RUN_DRAFT,
} from '../../../core/models/payroll-run.model';
import { PayrollItemFormModalComponent } from '../payroll-item-form-modal/payroll-item-form-modal.component';
import { PayrollPayModalComponent } from '../payroll-pay-modal/payroll-pay-modal.component';
import {
  computePayrollRunSummary,
  formatPayrollDate,
  payrollItemDescriptionKey,
  payrollItemTypeLabelKey,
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
    PayrollItemFormModalComponent,
    PayrollPayModalComponent,
    FormFieldFooterComponent,
  ],
  templateUrl: './payroll-run-details.component.html',
  styleUrls: ['../payroll-shared.scss', './payroll-run-details.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollRunDetailsComponent {
  protected readonly i18n = inject(I18nService);
  private readonly currencyFormat = inject(CurrencyFormatService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PayrollRunsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);

  protected readonly loading = signal(true);
  protected readonly actionBusy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = createTransientMessageSignal();
  protected readonly detail = signal<PayrollRunDetailDto | null>(null);
  protected readonly items = signal<PayrollItemListItemDto[]>([]);
  protected readonly byEmployee = signal<PayrollItemsByEmployeeDto[]>([]);
  protected readonly hrPayrollAppPath = hrPayrollAppPath;
  protected readonly showItemModal = signal(false);
  protected readonly showPayModal = signal(false);
  protected readonly editItem = signal<PayrollItemListItemDto | null>(null);
  protected readonly editDraft = signal(false);
  protected readonly showFieldErrors = signal(false);

  protected readonly payrollRunStatusLabelKey = payrollRunStatusLabelKey;
  protected readonly payrollRunStatusBadgeClass = payrollRunStatusBadgeClass;
  protected readonly payrollItemDescriptionKey = payrollItemDescriptionKey;
  protected readonly payrollItemTypeLabelKey = payrollItemTypeLabelKey;
  protected readonly formatPayrollDate = formatPayrollDate;
  protected formatPayrollMoney = (amount: number) => this.currencyFormat.format(amount);
  protected payrollCurrencySuffix = (): string => this.currencyFormat.currencySuffix();
  protected readonly totals = computed(() => computePayrollRunSummary(this.items()));
  protected readonly employeeCount = computed(() => this.byEmployee().length);

  protected readonly draftForm = this.fb.nonNullable.group({
    periodStart: ['', Validators.required],
    periodEnd: ['', Validators.required],
    notes: [''],
  });

  constructor() {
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

  protected canEditItems(): boolean {
    return this.hasEditPermission() && this.isDraft() && !this.actionBusy();
  }

  protected canComplete(): boolean {
    return (
      authHasModuleApprovePermission(this.auth, 'hr.payroll') &&
      this.isDraft() &&
      this.items().length > 0 &&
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

  protected employeeDisplayName(row: PayrollItemsByEmployeeDto): string {
    return this.lang() === 'ar' ? row.employeeNameAr : row.employeeNameEn;
  }

  protected employeeInitials(row: PayrollItemsByEmployeeDto): string {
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

  protected openAddItem(): void {
    this.editItem.set(null);
    this.showItemModal.set(true);
  }

  protected openEditItem(row: PayrollItemListItemDto): void {
    this.editItem.set(row);
    this.showItemModal.set(true);
  }

  protected closeItemModal(): void {
    this.showItemModal.set(false);
    this.editItem.set(null);
  }

  protected onItemSaved(): void {
    this.closeItemModal();
    this.loadItems();
  }

  protected deleteItem(row: PayrollItemListItemDto): void {
    if (!this.canEditItems() || !confirm(this.i18n.translate('payrollDetails.confirmDeleteItem'))) {
      return;
    }
    this.actionBusy.set(true);
    this.api
      .deleteItem(row.publicId)
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadItems(),
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }

  protected generateFromEmployees(): void {
    this.generateItems('ActiveEmployees');
  }

  protected generateFromContracts(): void {
    this.generateItems('ActiveContracts');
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

  private generateItems(source: 'ActiveEmployees' | 'ActiveContracts'): void {
    const d = this.detail();
    if (!d || !this.canEditItems()) {
      return;
    }
    const key =
      source === 'ActiveEmployees'
        ? 'payrollDetails.confirmGenerateEmployees'
        : 'payrollDetails.confirmGenerateContracts';
    if (!confirm(this.i18n.translate(key))) {
      return;
    }
    this.actionBusy.set(true);
    this.api
      .generateItems(d.publicId, { source, skipExistingEmployees: true })
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.success.set(
            this.i18n.translate('payrollDetails.generateSuccess', {
              added: res.itemsAdded,
              skipped: res.employeesSkipped,
            }),
          );
          this.loadItems();
        },
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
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
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      detail: this.api.getByPublicId(pid),
      items: this.api.listItems(pid, { pageNumber: 1, pageSize: 500 }),
      byEmployee: this.api.listItemsByEmployee(pid),
    })
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ detail, items, byEmployee }) => {
          this.detail.set(detail);
          this.items.set(items.items ?? []);
          this.byEmployee.set(byEmployee);
          if (detail.branchPublicId?.trim()) {
            writeStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY, detail.branchPublicId);
          }
        },
        error: (err: unknown) => {
          this.detail.set(null);
          this.items.set([]);
          this.byEmployee.set([]);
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
      items: this.api.listItems(d.publicId, { pageNumber: 1, pageSize: 500 }),
      byEmployee: this.api.listItemsByEmployee(d.publicId),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ items, byEmployee }) => {
          this.items.set(items.items ?? []);
          this.byEmployee.set(byEmployee);
        },
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }
}
