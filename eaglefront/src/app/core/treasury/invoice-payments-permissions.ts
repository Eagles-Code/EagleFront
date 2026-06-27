import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const INVOICE_PAYMENT_PERMISSIONS = {
  view: buildEaglePermissionCode('treasury.payment', 'View'),
  create: buildEaglePermissionCode('treasury.payment', 'Create'),
  edit: buildEaglePermissionCode('treasury.payment', 'Edit'),
  delete: buildEaglePermissionCode('treasury.payment', 'Delete'),
  export: buildEaglePermissionCode('treasury.payment', 'Export'),
} as const;

export function authHasInvoicePaymentPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
