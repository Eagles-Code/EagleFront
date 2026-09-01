import { createToastErrorSignal } from '../../../core/ui/transient-message.util';
import { toastPermissionWarning } from '../../../core/ui/toast-feedback.util';
import { ToastService } from '../../../core/ui/toast.service';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, effect } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize, startWith } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';
import { AppDateInputComponent } from '../../../core/forms';
import { FormFieldFooterComponent } from '../../../core/forms/form-field-footer.component';
import { BranchLookupService } from '../../../core/branches/branch-lookup.service';
import { TokenStore } from '../../../core/auth/token-store.service';
import {
  PAYROLL_LIST_BRANCH_STORAGE_KEY,
  readStoredHrBranch,
  resolveDefaultHrBranchPublicId,
  writeStoredHrBranch,
} from '../../../core/hr/hr-branch-context';
import { PAYROLL_PERMISSIONS, authHasPayrollPermission } from '../../../core/hr/payroll-permissions';
import { PayrollRunsService } from '../../../core/hr/payroll-runs.service';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import type { BranchLookupItem } from '../../../core/models/branch-lookup.model';
import { branchLookupLabel } from '../../journal-entries/journal-entry.utils';
import { firstDayOfMonthInput, lastDayOfMonthInput, resolvePayrollError } from '../payroll.util';

@Component({
  selector: 'app-add-edit-payroll-run',
  imports: [RouterLink, ReactiveFormsModule, TranslatePipe, FormFieldFooterComponent, AppDateInputComponent],
  templateUrl: './add-edit-payroll-run.component.html',
  styleUrls: ['../payroll-shared.scss', './add-edit-payroll-run.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddEditPayrollRunComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly tokenStore = inject(TokenStore);
  private readonly api = inject(PayrollRunsService);
  private readonly branchLookup = inject(BranchLookupService);

  protected readonly saving = signal(false);
  protected readonly showFieldErrors = signal(false);
  protected readonly branches = signal<BranchLookupItem[]>([]);

  protected readonly form = this.fb.nonNullable.group({
    branchPublicId: ['', Validators.required],
    periodStart: [firstDayOfMonthInput(), Validators.required],
    periodEnd: [lastDayOfMonthInput(), Validators.required],
    notes: [''],
  });

  protected readonly periodStartValue = toSignal(
    this.form.controls.periodStart.valueChanges.pipe(startWith(this.form.controls.periodStart.value)),
    { initialValue: this.form.controls.periodStart.value },
  );

  constructor() {
    effect(() => {
      if (!this.hasCreatePermission()) {
        toastPermissionWarning(this.toast, this.i18n.translate('payrollForm.noPermission'), 'add-edit-payroll-run-perm-0');
      }
    });

    this.auth.loadCurrentUser().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    this.branchLookup
      .getLookup()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list: BranchLookupItem[]) => {
          this.branches.set(list);
          const current = this.form.controls.branchPublicId.value?.trim();
          if (!current) {
            const resolved = resolveDefaultHrBranchPublicId(
              readStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY),
              this.tokenStore.getBranchPublicId(),
              list,
            );
            if (resolved) {
              this.form.patchValue({ branchPublicId: resolved });
            }
          }
        },
      });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected hasCreatePermission(): boolean {
    return authHasPayrollPermission(this.auth, PAYROLL_PERMISSIONS.create);
  }

  protected branchLabel(b: BranchLookupItem): string {
    return branchLookupLabel(b, this.lang());
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/app/hr/payroll/runs');
  }

  protected save(): void {
    if (!this.hasCreatePermission() || this.form.invalid) {
      this.showFieldErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    const raw = this.form.getRawValue();
    if (raw.periodEnd < raw.periodStart) {
      this.error.set(this.i18n.translate('payrollForm.validationPeriodOrder'));
      return;
    }
    this.saving.set(true);
    const branchId = raw.branchPublicId.trim();
    writeStoredHrBranch(PAYROLL_LIST_BRANCH_STORAGE_KEY, branchId);
    this.tokenStore.setBranchPublicId(branchId);
    this.api
      .create({
        branchPublicId: branchId,
        periodStart: raw.periodStart,
        periodEnd: raw.periodEnd,
        notes: raw.notes.trim() || null,
      })
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (id) => void this.router.navigate(['/app/hr/payroll/runs', id]),
        error: (err: unknown) => this.error.set(resolvePayrollError(err, this.i18n)),
      });
  }
}
