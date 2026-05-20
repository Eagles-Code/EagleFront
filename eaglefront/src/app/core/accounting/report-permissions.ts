import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const REPORT_PERMISSIONS = {
  view: buildEaglePermissionCode('accounting.journal', 'View'),
} as const;

export const ACCOUNTING_SETTING_PERMISSIONS = {
  view: buildEaglePermissionCode('accounting.setting', 'View'),
  edit: buildEaglePermissionCode('accounting.setting', 'Edit'),
} as const;
