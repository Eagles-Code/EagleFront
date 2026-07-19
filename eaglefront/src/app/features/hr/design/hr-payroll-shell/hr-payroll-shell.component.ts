import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { PAYROLL_PERMISSIONS, authHasPayrollPermission } from '../../../../core/hr/payroll-permissions';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../../core/i18n/translate.pipe';

export interface HrPayrollNavItem {
  path: string;
  labelKey: string;
  icon: string;
  permission?: string;
}

@Component({
  selector: 'app-hr-payroll-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: './hr-payroll-shell.component.html',
  styleUrls: ['./hr-payroll-shell.component.scss'],
  host: { class: 'hr-theme--payroll' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrPayrollShellComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);

  protected readonly nav: HrPayrollNavItem[] = [
    { path: 'runs', labelKey: 'payrollShell.navRuns', icon: 'payments', permission: PAYROLL_PERMISSIONS.view },
    { path: 'work-entries', labelKey: 'payrollShell.navWorkEntries', icon: 'pending_actions', permission: PAYROLL_PERMISSIONS.view },
    { path: 'structure-types', labelKey: 'payrollShell.navStructureTypes', icon: 'schema', permission: PAYROLL_PERMISSIONS.view },
    { path: 'structures', labelKey: 'payrollShell.navStructures', icon: 'account_tree', permission: PAYROLL_PERMISSIONS.view },
    { path: 'rule-categories', labelKey: 'payrollShell.navRuleCategories', icon: 'category', permission: PAYROLL_PERMISSIONS.view },
    { path: 'rules', labelKey: 'payrollShell.navSalaryRules', icon: 'rule', permission: PAYROLL_PERMISSIONS.view },
    { path: 'rule-parameters', labelKey: 'payrollShell.navRuleParameters', icon: 'tune', permission: PAYROLL_PERMISSIONS.view },
    { path: 'work-entry-types', labelKey: 'payrollShell.navWorkEntryTypes', icon: 'schedule', permission: PAYROLL_PERMISSIONS.view },
    { path: 'other-input-types', labelKey: 'payrollShell.navOtherInputTypes', icon: 'input', permission: PAYROLL_PERMISSIONS.view },
    { path: 'reports', labelKey: 'payrollShell.navReports', icon: 'analytics', permission: PAYROLL_PERMISSIONS.view },
    { path: 'settings', labelKey: 'payrollShell.navSettings', icon: 'settings', permission: PAYROLL_PERMISSIONS.view },
  ];

  protected canSee(item: HrPayrollNavItem): boolean {
    if (!item.permission) {
      return true;
    }
    return authHasPayrollPermission(this.auth, item.permission);
  }

  protected canCreateRun(): boolean {
    return authHasPayrollPermission(this.auth, PAYROLL_PERMISSIONS.create);
  }
}
