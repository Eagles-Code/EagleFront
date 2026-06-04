import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** HR departments API permissions (`hr.department.*` / `Hr.Department.*`). */
export const DEPARTMENT_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.department', 'View'),
  create: buildEaglePermissionCode('hr.department', 'Create'),
  edit: buildEaglePermissionCode('hr.department', 'Edit'),
  delete: buildEaglePermissionCode('hr.department', 'Delete'),
} as const;

export function authHasDepartmentPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
