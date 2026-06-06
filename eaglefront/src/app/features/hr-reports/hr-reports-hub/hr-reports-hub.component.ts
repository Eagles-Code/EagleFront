import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { authHasHrReportPermission } from '../../../core/reports/hr-report-permissions';
import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';
import { hrReportsAppPath } from '../hr-reports.routes';

@Component({
  selector: 'app-hr-reports-hub',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './hr-reports-hub.component.html',
  styleUrls: ['../../accounting-reports/rep-shared.scss', './hr-reports-hub.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrReportsHubComponent {
  protected readonly i18n = inject(I18nService);
  private readonly auth = inject(AuthService);

  protected readonly hubPath = hrReportsAppPath();
  protected readonly attendanceLocalPath = '/app/hr/attendance-reports';

  protected readonly reports = [
    { path: hrReportsAppPath('attendance-summary'), key: 'hrReports.items.attendanceSummary' },
    { path: hrReportsAppPath('attendance-by-employee'), key: 'hrReports.items.attendanceByEmployee' },
    { path: hrReportsAppPath('leave-summary'), key: 'hrReports.items.leaveSummary' },
    { path: hrReportsAppPath('leave-by-leave-type'), key: 'hrReports.items.leaveByLeaveType' },
    { path: hrReportsAppPath('payroll-summary'), key: 'hrReports.items.payrollSummary' },
    { path: hrReportsAppPath('payroll-by-item-type'), key: 'hrReports.items.payrollByItemType' },
    { path: hrReportsAppPath('workforce-summary'), key: 'hrReports.items.workforceSummary' },
    { path: hrReportsAppPath('salary-by-department'), key: 'hrReports.items.salaryByDepartment' },
    { path: hrReportsAppPath('contract-expiry'), key: 'hrReports.items.contractExpiry' },
  ] as const;

  protected hasViewPermission(): boolean {
    return authHasHrReportPermission(this.auth);
  }
}
