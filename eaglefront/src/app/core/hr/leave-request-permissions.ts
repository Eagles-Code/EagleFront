import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const LEAVE_REQUEST_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.leave-request', 'View'),
  create: buildEaglePermissionCode('hr.leave-request', 'Create'),
  edit: buildEaglePermissionCode('hr.leave-request', 'Edit'),
  delete: buildEaglePermissionCode('hr.leave-request', 'Delete'),
} as const;

const VIEW_ALIASES: readonly string[] = [
  LEAVE_REQUEST_PERMISSIONS.view,
  'hr.leave-request.view',
  'Hr.LeaveRequest.View',
  'HR.LeaveRequest.View',
];

const CREATE_ALIASES: readonly string[] = [
  LEAVE_REQUEST_PERMISSIONS.create,
  'hr.leave-request.create',
  'Hr.LeaveRequest.Create',
  'HR.LeaveRequest.Create',
];

const EDIT_ALIASES: readonly string[] = [
  LEAVE_REQUEST_PERMISSIONS.edit,
  'hr.leave-request.edit',
  'Hr.LeaveRequest.Edit',
  'HR.LeaveRequest.Edit',
];

const DELETE_ALIASES: readonly string[] = [
  LEAVE_REQUEST_PERMISSIONS.delete,
  'hr.leave-request.delete',
  'Hr.LeaveRequest.Delete',
  'HR.LeaveRequest.Delete',
];

export const LEAVE_REQUEST_NAV_PERMISSION_ALIASES: readonly string[] = [
  ...VIEW_ALIASES,
  ...CREATE_ALIASES,
  ...EDIT_ALIASES,
  ...DELETE_ALIASES,
];

function authHasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasLeaveRequestPermission(auth: AuthService, code: string): boolean {
  if (code === LEAVE_REQUEST_PERMISSIONS.view) {
    return authHasAny(auth, VIEW_ALIASES);
  }
  if (code === LEAVE_REQUEST_PERMISSIONS.create) {
    return authHasAny(auth, CREATE_ALIASES);
  }
  if (code === LEAVE_REQUEST_PERMISSIONS.edit) {
    return authHasAny(auth, EDIT_ALIASES);
  }
  if (code === LEAVE_REQUEST_PERMISSIONS.delete) {
    return authHasAny(auth, DELETE_ALIASES);
  }
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
