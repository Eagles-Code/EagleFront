import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const TRANSACTION_PERMISSIONS = {
  view: buildEaglePermissionCode('treasury.transaction', 'View'),
  create: buildEaglePermissionCode('treasury.transaction', 'Create'),
  edit: buildEaglePermissionCode('treasury.transaction', 'Edit'),
  delete: buildEaglePermissionCode('treasury.transaction', 'Delete'),
  approve: buildEaglePermissionCode('treasury.transaction', 'Approve'),
  print: buildEaglePermissionCode('treasury.transaction', 'Print'),
} as const;

export function authHasTransactionPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
