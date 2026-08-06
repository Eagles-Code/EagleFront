import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrLoanPoliciesService } from '../../../../core/hr/hr-loan-policies.service';
import { authHasHrSettingsEdit, authHasHrSettingsView } from '../../../../core/hr/hr-settings-permissions';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { HrLoanPoliciesDto } from '../../../../core/models/hr-settings.model';
import {
  HR_EXTRA_SETTING_KEYS,
  HR_LOAN_EXTRA_KEYS,
} from '../../../../core/system-settings/hr-extra-settings-keys';
import { SystemSettingsService } from '../../../../core/system-settings/system-settings.service';
import {
  loadSettingsByKeys,
  parseSettingInt,
  saveChangedSettings,
  type SettingsValueMap,
} from '../../../../core/system-settings/system-settings-bulk.util';
import { ToastService } from '../../../../core/ui/toast.service';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';

@Component({
  selector: 'app-hr-settings-loan-tab',
  imports: [ReactiveFormsModule, TranslatePipe],
  templateUrl: './hr-settings-loan-tab.component.html',
  styleUrls: ['./hr-settings-loan-tab.component.scss', '../../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrSettingsLoanTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly loan = inject(HrLoanPoliciesService);
  private readonly systemSettings = inject(SystemSettingsService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);

  private loanSnap: HrLoanPoliciesDto | null = null;
  private extraInitial: SettingsValueMap = new Map();

  protected readonly form = this.fb.nonNullable.group({
    minServiceMonths: [12],
    maxMultiplier: [3],
    allowMultipleActiveLoans: [false],
    maxAmount: [0],
    minMonthsBeforeNewLoan: [6],
    repaymentMonths: [12],
  });

  constructor() {
    if (!authHasHrSettingsView(this.auth)) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('hrSettingsHub.noPermission'));
      return;
    }

    forkJoin({
      loan: this.loan.get(),
      extra: loadSettingsByKeys(this.systemSettings, HR_LOAN_EXTRA_KEYS),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ loan: ln, extra }) => {
          this.loanSnap = ln;
          this.extraInitial = new Map(extra);
          this.form.patchValue({
            minServiceMonths: ln.minServiceMonths,
            maxMultiplier: ln.maxMultiplier,
            allowMultipleActiveLoans: ln.allowMultipleActiveLoans,
            maxAmount: parseSettingInt(extra.get(HR_EXTRA_SETTING_KEYS.loanMaxAmount), 0),
            minMonthsBeforeNewLoan: parseSettingInt(extra.get(HR_EXTRA_SETTING_KEYS.loanMinMonthsBeforeNewLoan), 6),
            repaymentMonths: parseSettingInt(extra.get(HR_EXTRA_SETTING_KEYS.loanRepaymentMonths), 12),
          });
          this.loading.set(false);
        },
        error: () => {
          this.error.set(this.i18n.translate('hrSettingsHub.policyLoadError'));
          this.loading.set(false);
        },
      });
  }

  protected canEdit(): boolean {
    return authHasHrSettingsEdit(this.auth);
  }

  protected save(): void {
    if (!this.canEdit()) return;
    const raw = this.form.getRawValue();
    const extraCurrent: Record<string, string | null> = {
      [HR_EXTRA_SETTING_KEYS.loanMaxAmount]: String(raw.maxAmount),
      [HR_EXTRA_SETTING_KEYS.loanMinMonthsBeforeNewLoan]: String(raw.minMonthsBeforeNewLoan),
      [HR_EXTRA_SETTING_KEYS.loanRepaymentMonths]: String(raw.repaymentMonths),
    };

    this.saving.set(true);
    this.saved.set(false);
    forkJoin([
      this.loan.save({
        minServiceMonths: raw.minServiceMonths,
        maxMultiplier: raw.maxMultiplier,
        allowMultipleActiveLoans: raw.allowMultipleActiveLoans,
      }),
      saveChangedSettings(this.systemSettings, this.extraInitial, extraCurrent),
    ])
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.success(this.i18n.translate('hrSettingsHub.policySaved'));
          this.saved.set(true);
          this.loanSnap = {
            minServiceMonths: raw.minServiceMonths,
            maxMultiplier: raw.maxMultiplier,
            allowMultipleActiveLoans: raw.allowMultipleActiveLoans,
          };
          for (const [k, v] of Object.entries(extraCurrent)) {
            this.extraInitial.set(k, v);
          }
        },
        error: () => this.error.set(this.i18n.translate('hrSettingsHub.policySaveError')),
      });
  }
}
