import type { AuthService } from '../auth/auth.service';
import type { ReportPermission } from '../../features/reports/report-registry';
import {
  HR_REPORT_PERMISSIONS,
  HR_REPORT_NAV_PERMISSION_ALIASES,
  authHasHrReportExportPermission,
  authHasHrReportPermission,
  authHasHrReportPrintPermission,
} from './hr-report-permissions';

export {
  HR_REPORT_PERMISSIONS,
  HR_REPORT_NAV_PERMISSION_ALIASES,
  authHasHrReportExportPermission,
  authHasHrReportPermission,
  authHasHrReportPrintPermission,
};

export const REPORTS_NAV_PERMISSION_ALIASES = HR_REPORT_NAV_PERMISSION_ALIASES;

const JOURNAL_VIEW_ALIASES: readonly string[] = [
  'accounting.journal.view',
  'Accounting.Journal.View',
];

export function authHasOperationalReportPermission(
  auth: AuthService,
  permission: ReportPermission = 'reports.view',
): boolean {
  if (permission === 'accounting.journal.view') {
    return (
      JOURNAL_VIEW_ALIASES.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p)) ||
      authHasHrReportPermission(auth)
    );
  }
  return authHasHrReportPermission(auth);
}
