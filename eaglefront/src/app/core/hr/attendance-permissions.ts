import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** HR attendance API permissions (`hr.attendance.*` / `Hr.Attendance.*`). */
export const ATTENDANCE_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.attendance', 'View'),
  create: buildEaglePermissionCode('hr.attendance', 'Create'),
  edit: buildEaglePermissionCode('hr.attendance', 'Edit'),
  delete: buildEaglePermissionCode('hr.attendance', 'Delete'),
  /** Same as create — import from ZKT / Excel */
  import: buildEaglePermissionCode('hr.attendance', 'Create'),
  /** Approve/post import batch (separate from edit). */
  approve: buildEaglePermissionCode('hr.attendance', 'Approve'),
} as const;

export function authHasAttendancePermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
