import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { HrAttendancePoliciesService } from '../../../core/hr/hr-attendance-policies.service';
import { LEAVE_TYPE_PERMISSIONS, authHasLeaveTypePermission } from '../../../core/hr/leave-type-permissions';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

type SettingsTab = 'leave' | 'attendance' | 'overtime' | 'payroll';

@Component({
  selector: 'app-hr-settings-hub',
  imports: [RouterLink, ReactiveFormsModule, TranslatePipe],
  templateUrl: './hr-settings-hub.component.html',
  styleUrls: ['../payroll-shared.scss', './hr-settings-hub.component.scss'],
  host: { class: 'hr-theme--enterprise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrSettingsHubComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);
  private readonly policies = inject(HrAttendancePoliciesService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly activeTab = signal<SettingsTab>('leave');
  protected readonly policySaved = signal(false);
  protected readonly policyError = signal<string | null>(null);

  protected readonly policyForm = this.fb.nonNullable.group({
    graceMinutesLate: [0],
    graceMinutesEarlyLeave: [0],
    requireCheckOut: [true],
    overtimeMultiplier: [1.5],
    missionDailyAllowance: [0],
  });

  constructor() {
    this.policies
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => this.policyForm.patchValue(p),
        error: () => this.policyError.set(this.i18n.translate('hrSettingsHub.policyLoadError')),
      });
  }

  protected lang(): string {
    return this.i18n.lang();
  }

  protected canLeaveTypes(): boolean {
    return authHasLeaveTypePermission(this.auth, LEAVE_TYPE_PERMISSIONS.view);
  }

  protected setTab(tab: SettingsTab): void {
    this.activeTab.set(tab);
  }

  protected savePolicies(): void {
    const raw = this.policyForm.getRawValue();
    this.policies
      .save(raw)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.policySaved.set(true);
          this.policyError.set(null);
        },
        error: () => this.policyError.set(this.i18n.translate('hrSettingsHub.policySaveError')),
      });
  }
}
