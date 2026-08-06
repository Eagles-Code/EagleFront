import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { ToastService } from '../../../../core/ui/toast.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { AuthService } from '../../../../core/auth/auth.service';
import { HrPayrollPoliciesService } from '../../../../core/hr/hr-payroll-policies.service';
import { authHasHrSettingsEdit, authHasHrSettingsView } from '../../../../core/hr/hr-settings-permissions';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';
import type { HrPayrollPoliciesDto } from '../../../../core/models/hr-settings.model';
import {
  HR_EXTRA_SETTING_KEYS,
  HR_PAYROLL_EXTRA_KEYS,
} from '../../../../core/system-settings/hr-extra-settings-keys';
import { SystemSettingsService } from '../../../../core/system-settings/system-settings.service';
import {
  loadSettingsByKeys,
  parseSettingInt,
  parseSettingString,
  saveChangedSettings,
  type SettingsValueMap,
} from '../../../../core/system-settings/system-settings-bulk.util';
import { createToastErrorSignal } from '../../../../core/ui/transient-message.util';

@Component({
  selector: 'app-hr-settings-payroll-tab',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  templateUrl: './hr-settings-payroll-tab.component.html',
  styleUrls: ['./hr-settings-payroll-tab.component.scss', '../../design/hr-design-shared.scss'],
    host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrSettingsPayrollTabComponent {
  protected readonly error = createToastErrorSignal();
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);
  private readonly policies = inject(HrPayrollPoliciesService);
  private readonly systemSettings = inject(SystemSettingsService);
  private readonly auth = inject(AuthService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  private extraInitial: SettingsValueMap = new Map();

  protected readonly form = this.fb.group({
    socialInsurancePercentageEmployee: [0],
    socialInsurancePercentageCompany: [0],
    insurableSalaryBase: [2],
    healthInsuranceMode: [2],
    healthInsurancePercentageEmployee: [0],
    healthInsuranceFixedAmount: [0],
    salaryCalculationType: ['monthly'],
    payrollDay: [25],
    taxBracketsJson: ['[]'],
  });

  constructor() {
    if (!authHasHrSettingsView(this.auth)) {
      this.loading.set(false);
      this.error.set(this.i18n.translate('hrSettingsHub.noPermission'));
      return;
    }

    forkJoin({
      policy: this.policies.get(),
      extra: loadSettingsByKeys(this.systemSettings, HR_PAYROLL_EXTRA_KEYS),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ policy: p, extra }) => {
          this.extraInitial = new Map(extra);
          this.form.patchValue({
            socialInsurancePercentageEmployee: p.socialInsurancePercentageEmployee,
            socialInsurancePercentageCompany: p.socialInsurancePercentageCompany,
            insurableSalaryBase: p.insurableSalaryBase,
            healthInsuranceMode: p.healthInsuranceMode,
            healthInsurancePercentageEmployee: p.healthInsurancePercentageEmployee,
            healthInsuranceFixedAmount: p.healthInsuranceFixedAmount,
            salaryCalculationType: parseSettingString(extra.get(HR_EXTRA_SETTING_KEYS.salaryCalculationType), 'monthly'),
            payrollDay: parseSettingInt(extra.get(HR_EXTRA_SETTING_KEYS.payrollDay), 25),
            taxBracketsJson: parseSettingString(extra.get(HR_EXTRA_SETTING_KEYS.taxBracketsJson), '[]'),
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

  protected isHealthPercentageMode(): boolean {
    return Number(this.form.controls.healthInsuranceMode.value) === 1;
  }

  protected save(): void {
    if (!this.canEdit()) {
      return;
    }
    const raw = this.form.getRawValue();
    const body: HrPayrollPoliciesDto = {
      socialInsurancePercentageEmployee: Number(raw.socialInsurancePercentageEmployee ?? 0),
      socialInsurancePercentageCompany: Number(raw.socialInsurancePercentageCompany ?? 0),
      insurableSalaryBase: Number(raw.insurableSalaryBase ?? 2) as HrPayrollPoliciesDto['insurableSalaryBase'],
      healthInsuranceMode: Number(raw.healthInsuranceMode ?? 2) as HrPayrollPoliciesDto['healthInsuranceMode'],
      healthInsurancePercentageEmployee: Number(raw.healthInsurancePercentageEmployee ?? 0),
      healthInsuranceFixedAmount: Number(raw.healthInsuranceFixedAmount ?? 0),
    };

    this.saving.set(true);
    this.saved.set(false);
    const extraCurrent: Record<string, string | null> = {
      [HR_EXTRA_SETTING_KEYS.salaryCalculationType]: raw.salaryCalculationType ?? 'monthly',
      [HR_EXTRA_SETTING_KEYS.payrollDay]: String(raw.payrollDay ?? 25),
      [HR_EXTRA_SETTING_KEYS.taxBracketsJson]: raw.taxBracketsJson?.trim() || '[]',
    };

    forkJoin([
      this.policies.save(body),
      saveChangedSettings(this.systemSettings, this.extraInitial, extraCurrent),
    ])
      .pipe(finalize(() => this.saving.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.toast.success(this.i18n.translate('hrSettingsHub.policySaved'));
          this.saved.set(true);
          for (const [k, v] of Object.entries(extraCurrent)) {
            this.extraInitial.set(k, v);
          }
        },
        error: () => this.error.set(this.i18n.translate('hrSettingsHub.policySaveError')),
      });
  }
}
