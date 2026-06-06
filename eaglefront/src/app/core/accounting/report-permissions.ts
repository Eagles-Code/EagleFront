import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const REPORT_PERMISSIONS = {
  view: buildEaglePermissionCode('reports.view', 'View'),
} as const;

export const REPORT_VIEW_ALIASES: readonly string[] = [
  REPORT_PERMISSIONS.view,
  'reports.view',
  'Reports.Viewing.View',
  'Reports.View',
  buildEaglePermissionCode('accounting.journal', 'View'),
  'accounting.journal.view',
  'Accounting.Journal.View',
];

export const ACCOUNTING_SETTING_PERMISSIONS = {
  view: buildEaglePermissionCode('accounting.setting', 'View'),
  edit: buildEaglePermissionCode('accounting.setting', 'Edit'),
} as const;
