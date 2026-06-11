import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const PUBLIC_HOLIDAY_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.public-holiday', 'View'),
  create: buildEaglePermissionCode('hr.public-holiday', 'Create'),
  edit: buildEaglePermissionCode('hr.public-holiday', 'Edit'),
  delete: buildEaglePermissionCode('hr.public-holiday', 'Delete'),
} as const;

const VIEW_ALIASES: readonly string[] = [
  PUBLIC_HOLIDAY_PERMISSIONS.view,
  'hr.public-holiday.view',
  'Hr.PublicHoliday.View',
  'HR.PublicHoliday.View',
];

const CREATE_ALIASES: readonly string[] = [
  PUBLIC_HOLIDAY_PERMISSIONS.create,
  'hr.public-holiday.create',
  'Hr.PublicHoliday.Create',
  'HR.PublicHoliday.Create',
];

const EDIT_ALIASES: readonly string[] = [
  PUBLIC_HOLIDAY_PERMISSIONS.edit,
  'hr.public-holiday.edit',
  'Hr.PublicHoliday.Edit',
  'HR.PublicHoliday.Edit',
];

const DELETE_ALIASES: readonly string[] = [
  PUBLIC_HOLIDAY_PERMISSIONS.delete,
  'hr.public-holiday.delete',
  'Hr.PublicHoliday.Delete',
  'HR.PublicHoliday.Delete',
];

function authHasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasPublicHolidayPermission(auth: AuthService, code: string): boolean {
  if (code === PUBLIC_HOLIDAY_PERMISSIONS.view) {
    return authHasAny(auth, VIEW_ALIASES);
  }
  if (code === PUBLIC_HOLIDAY_PERMISSIONS.create) {
    return authHasAny(auth, CREATE_ALIASES);
  }
  if (code === PUBLIC_HOLIDAY_PERMISSIONS.edit) {
    return authHasAny(auth, EDIT_ALIASES);
  }
  if (code === PUBLIC_HOLIDAY_PERMISSIONS.delete) {
    return authHasAny(auth, DELETE_ALIASES);
  }
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
