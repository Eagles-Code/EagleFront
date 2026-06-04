import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const EMPLOYEE_CONTRACT_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.contract', 'View'),
  create: buildEaglePermissionCode('hr.contract', 'Create'),
  edit: buildEaglePermissionCode('hr.contract', 'Edit'),
  delete: buildEaglePermissionCode('hr.contract', 'Delete'),
} as const;

export function authHasEmployeeContractPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
