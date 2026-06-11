import type { AuthService } from '../auth/auth.service';
import { authHasModuleExportPermission, authHasModulePrintPermission } from '../permissions/document-action-permissions';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const HR_REPORT_PERMISSIONS = {
  view: buildEaglePermissionCode('reports.view', 'View'),
  export: buildEaglePermissionCode('reports.view', 'Export'),
  print: buildEaglePermissionCode('reports.view', 'Print'),
} as const;

const VIEW_ALIASES: readonly string[] = [
  HR_REPORT_PERMISSIONS.view,
  'reports.view',
  'reports.view.view',
  'Reports.Viewing.View',
  'Reports.View',
];

export const HR_REPORT_NAV_PERMISSION_ALIASES: readonly string[] = VIEW_ALIASES;

const EXPORT_ALIASES: readonly string[] = [
  HR_REPORT_PERMISSIONS.export,
  'reports.view.export',
  'reports.export',
  'reports.export.view',
  'Reports.Viewing.Export',
  'Reports.Export.View',
  'Reports.Export',
];

const PRINT_ALIASES: readonly string[] = [
  HR_REPORT_PERMISSIONS.print,
  'reports.view.print',
  'hr.report-print.view',
  'Reports.Viewing.Print',
];

export function authHasHrReportPermission(auth: AuthService): boolean {
  return VIEW_ALIASES.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasHrReportExportPermission(auth: AuthService): boolean {
  return authHasModuleExportPermission(auth, 'reports.view')
    || EXPORT_ALIASES.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasHrReportPrintPermission(auth: AuthService): boolean {
  return authHasModulePrintPermission(auth, 'reports.view')
    || PRINT_ALIASES.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}
