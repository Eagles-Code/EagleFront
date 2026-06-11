import type { AuthService } from '../auth/auth.service';
import { authHasModuleExportPermission, authHasModulePrintPermission } from '../permissions/document-action-permissions';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const REPORT_PERMISSIONS = {
  view: buildEaglePermissionCode('reports.view', 'View'),
  export: buildEaglePermissionCode('reports.view', 'Export'),
  print: buildEaglePermissionCode('reports.view', 'Print'),
} as const;

export const REPORT_VIEW_ALIASES: readonly string[] = [
  REPORT_PERMISSIONS.view,
  'reports.view',
  'reports.view.view',
  'Reports.Viewing.View',
  'Reports.View',
  buildEaglePermissionCode('accounting.journal', 'View'),
  'accounting.journal.view',
  'Accounting.Journal.View',
];

export const REPORT_EXPORT_ALIASES: readonly string[] = [
  REPORT_PERMISSIONS.export,
  'reports.view.export',
  'reports.export',
  'reports.export.view',
  'Reports.Viewing.Export',
  'Reports.Export.View',
  'Reports.Export',
];

export const REPORT_PRINT_ALIASES: readonly string[] = [
  REPORT_PERMISSIONS.print,
  'reports.view.print',
  'reports.print',
  'reports.print.view',
  'Reports.Viewing.Print',
  'Reports.Print.View',
];

export function authHasReportExportPermission(auth: AuthService): boolean {
  return authHasModuleExportPermission(auth, 'reports.view')
    || REPORT_EXPORT_ALIASES.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasReportPrintPermission(auth: AuthService): boolean {
  return authHasModulePrintPermission(auth, 'reports.view')
    || REPORT_PRINT_ALIASES.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export const ACCOUNTING_SETTING_PERMISSIONS = {
  view: buildEaglePermissionCode('accounting.setting', 'View'),
  edit: buildEaglePermissionCode('accounting.setting', 'Edit'),
} as const;
