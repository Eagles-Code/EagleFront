import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** HR employees API permissions (`hr.employee.*` / `Hr.Employee.*`). */
export const EMPLOYEE_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.employee', 'View'),
  create: buildEaglePermissionCode('hr.employee', 'Create'),
  edit: buildEaglePermissionCode('hr.employee', 'Edit'),
  delete: buildEaglePermissionCode('hr.employee', 'Delete'),
} as const;

export function authHasEmployeePermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
