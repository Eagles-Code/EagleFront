import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** HR leave type API permissions (`hr.leave-type.*` / `Hr.LeaveType.*`). */
export const LEAVE_TYPE_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.leave-type', 'View'),
  create: buildEaglePermissionCode('hr.leave-type', 'Create'),
  edit: buildEaglePermissionCode('hr.leave-type', 'Edit'),
  delete: buildEaglePermissionCode('hr.leave-type', 'Delete'),
} as const;

const VIEW_ALIASES: readonly string[] = [
  LEAVE_TYPE_PERMISSIONS.view,
  'hr.leave-type.view',
  'Hr.LeaveType.View',
  'HR.LeaveType.View',
];

const CREATE_ALIASES: readonly string[] = [
  LEAVE_TYPE_PERMISSIONS.create,
  'hr.leave-type.create',
  'Hr.LeaveType.Create',
  'HR.LeaveType.Create',
];

const EDIT_ALIASES: readonly string[] = [
  LEAVE_TYPE_PERMISSIONS.edit,
  'hr.leave-type.edit',
  'Hr.LeaveType.Edit',
  'HR.LeaveType.Edit',
];

const DELETE_ALIASES: readonly string[] = [
  LEAVE_TYPE_PERMISSIONS.delete,
  'hr.leave-type.delete',
  'Hr.LeaveType.Delete',
  'HR.LeaveType.Delete',
];

/** Sidebar + JWT/profile: any leave-type permission. */
export const LEAVE_TYPE_API_PERMISSION_ALIASES: readonly string[] = [
  ...VIEW_ALIASES,
  ...CREATE_ALIASES,
  ...EDIT_ALIASES,
  ...DELETE_ALIASES,
];

function authHasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasLeaveTypePermission(auth: AuthService, code: string): boolean {
  if (code === LEAVE_TYPE_PERMISSIONS.view) {
    return authHasAny(auth, VIEW_ALIASES);
  }
  if (code === LEAVE_TYPE_PERMISSIONS.create) {
    return authHasAny(auth, CREATE_ALIASES);
  }
  if (code === LEAVE_TYPE_PERMISSIONS.edit) {
    return authHasAny(auth, EDIT_ALIASES);
  }
  if (code === LEAVE_TYPE_PERMISSIONS.delete) {
    return authHasAny(auth, DELETE_ALIASES);
  }
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
