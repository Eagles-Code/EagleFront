import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** Expenses API permissions (`treasury.expense.*`). */
export const EXPENSE_PERMISSIONS = {
  view: buildEaglePermissionCode('treasury.expense', 'View'),
  create: buildEaglePermissionCode('treasury.expense', 'Create'),
  edit: buildEaglePermissionCode('treasury.expense', 'Edit'),
  delete: buildEaglePermissionCode('treasury.expense', 'Delete'),
  approve: buildEaglePermissionCode('treasury.expense', 'Approve'),
  print: buildEaglePermissionCode('treasury.expense', 'Print'),
} as const;

export function authHasExpensePermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
