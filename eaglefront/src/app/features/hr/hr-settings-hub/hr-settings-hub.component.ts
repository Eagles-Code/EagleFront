import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { authHasHrSettingsView } from '../../../core/hr/hr-settings-permissions';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { HrSettingsAttendanceTabComponent } from './tabs/hr-settings-attendance-tab.component';
import { HrSettingsLeaveTabComponent } from './tabs/hr-settings-leave-tab.component';
import { HrSettingsLoanTabComponent } from './tabs/hr-settings-loan-tab.component';
import { HrSettingsOvertimeTabComponent } from './tabs/hr-settings-overtime-tab.component';
import { HrSettingsPayrollTabComponent } from './tabs/hr-settings-payroll-tab.component';

type SettingsTab = 'leave' | 'attendance' | 'overtime' | 'payroll' | 'loan';

@Component({
  selector: 'app-hr-settings-hub',
  imports: [
    RouterLink,
    TranslatePipe,
    HrSettingsLeaveTabComponent,
    HrSettingsAttendanceTabComponent,
    HrSettingsOvertimeTabComponent,
    HrSettingsPayrollTabComponent,
    HrSettingsLoanTabComponent,
  ],
  templateUrl: './hr-settings-hub.component.html',
  styleUrls: ['../payroll-shared.scss', '../design/hr-design-shared.scss', './hr-settings-hub.component.scss'],
  host: { class: 'hr-theme--payroll hr-enterprise-page' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrSettingsHubComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);

  protected readonly activeTab = signal<SettingsTab>('leave');

  protected canViewSettings(): boolean {
    return authHasHrSettingsView(this.auth);
  }

  protected setTab(tab: SettingsTab): void {
    this.activeTab.set(tab);
  }
}
