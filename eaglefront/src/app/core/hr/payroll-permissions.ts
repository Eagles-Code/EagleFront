import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** HR payroll API permissions (`hr.payroll.*` / `Hr.Payroll.*`). */
export const PAYROLL_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.payroll', 'View'),
  create: buildEaglePermissionCode('hr.payroll', 'Create'),
  edit: buildEaglePermissionCode('hr.payroll', 'Edit'),
  delete: buildEaglePermissionCode('hr.payroll', 'Delete'),
} as const;

const VIEW_ALIASES: readonly string[] = [
  PAYROLL_PERMISSIONS.view,
  'hr.payroll.view',
  'Hr.Payroll.View',
  'HR.Payroll.View',
];

const CREATE_ALIASES: readonly string[] = [
  PAYROLL_PERMISSIONS.create,
  'hr.payroll.create',
  'Hr.Payroll.Create',
  'HR.Payroll.Create',
];

const EDIT_ALIASES: readonly string[] = [
  PAYROLL_PERMISSIONS.edit,
  'hr.payroll.edit',
  'Hr.Payroll.Edit',
  'HR.Payroll.Edit',
];

const DELETE_ALIASES: readonly string[] = [
  PAYROLL_PERMISSIONS.delete,
  'hr.payroll.delete',
  'Hr.Payroll.Delete',
  'HR.Payroll.Delete',
];

/** Sidebar: any payroll permission. */
export const PAYROLL_API_PERMISSION_ALIASES: readonly string[] = [
  ...VIEW_ALIASES,
  ...CREATE_ALIASES,
  ...EDIT_ALIASES,
  ...DELETE_ALIASES,
];

function authHasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasPayrollPermission(auth: AuthService, code: string): boolean {
  if (code === PAYROLL_PERMISSIONS.view) {
    return authHasAny(auth, VIEW_ALIASES);
  }
  if (code === PAYROLL_PERMISSIONS.create) {
    return authHasAny(auth, CREATE_ALIASES);
  }
  if (code === PAYROLL_PERMISSIONS.edit) {
    return authHasAny(auth, EDIT_ALIASES);
  }
  if (code === PAYROLL_PERMISSIONS.delete) {
    return authHasAny(auth, DELETE_ALIASES);
  }
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
