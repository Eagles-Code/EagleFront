import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const LEGAL_RECORDS_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.disciplinary', 'View'),
  create: buildEaglePermissionCode('hr.disciplinary', 'Create'),
  edit: buildEaglePermissionCode('hr.disciplinary', 'Edit'),
  delete: buildEaglePermissionCode('hr.disciplinary', 'Delete'),
} as const;

const VIEW_ALIASES: readonly string[] = [
  LEGAL_RECORDS_PERMISSIONS.view,
  'hr.disciplinary.view',
  'Hr.Disciplinary.View',
  'HR.Disciplinary.View',
];

const CREATE_ALIASES: readonly string[] = [
  LEGAL_RECORDS_PERMISSIONS.create,
  'hr.disciplinary.create',
  'Hr.Disciplinary.Create',
  'HR.Disciplinary.Create',
];

const EDIT_ALIASES: readonly string[] = [
  LEGAL_RECORDS_PERMISSIONS.edit,
  'hr.disciplinary.edit',
  'Hr.Disciplinary.Edit',
  'HR.Disciplinary.Edit',
];

const DELETE_ALIASES: readonly string[] = [
  LEGAL_RECORDS_PERMISSIONS.delete,
  'hr.disciplinary.delete',
  'Hr.Disciplinary.Delete',
  'HR.Disciplinary.Delete',
];

export const LEGAL_RECORDS_NAV_PERMISSION_ALIASES: readonly string[] = [
  ...VIEW_ALIASES,
  ...CREATE_ALIASES,
  ...EDIT_ALIASES,
  ...DELETE_ALIASES,
];

function authHasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasLegalRecordsPermission(auth: AuthService, code: string): boolean {
  if (code === LEGAL_RECORDS_PERMISSIONS.view) return authHasAny(auth, VIEW_ALIASES);
  if (code === LEGAL_RECORDS_PERMISSIONS.create) return authHasAny(auth, CREATE_ALIASES);
  if (code === LEGAL_RECORDS_PERMISSIONS.edit) return authHasAny(auth, EDIT_ALIASES);
  if (code === LEGAL_RECORDS_PERMISSIONS.delete) return authHasAny(auth, DELETE_ALIASES);
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
