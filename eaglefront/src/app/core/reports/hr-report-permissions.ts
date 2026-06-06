import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const HR_REPORT_PERMISSIONS = {
  view: buildEaglePermissionCode('reports.view', 'View'),
} as const;

const VIEW_ALIASES: readonly string[] = [
  HR_REPORT_PERMISSIONS.view,
  'reports.view',
  'Reports.Viewing.View',
  'Reports.View',
];

export const HR_REPORT_NAV_PERMISSION_ALIASES: readonly string[] = VIEW_ALIASES;

export function authHasHrReportPermission(auth: AuthService): boolean {
  return VIEW_ALIASES.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}
