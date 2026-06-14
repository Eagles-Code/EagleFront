import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const PURCHASE_INVOICE_PERMISSIONS = {
  view: buildEaglePermissionCode('purchases.invoice', 'View'),
  create: buildEaglePermissionCode('purchases.invoice', 'Create'),
  edit: buildEaglePermissionCode('purchases.invoice', 'Edit'),
  approve: buildEaglePermissionCode('purchases.invoice', 'Approve'),
} as const;

const viewAliases = [
  PURCHASE_INVOICE_PERMISSIONS.view,
  'purchases.invoice.view',
  'Purchases.Invoice.View',
] as const;

const createAliases = [
  PURCHASE_INVOICE_PERMISSIONS.create,
  'purchases.invoice.create',
  'Purchases.Invoice.Create',
] as const;

const editAliases = [
  PURCHASE_INVOICE_PERMISSIONS.edit,
  'purchases.invoice.edit',
  'Purchases.Invoice.Edit',
] as const;

const approveAliases = [
  PURCHASE_INVOICE_PERMISSIONS.approve,
  'purchases.invoice.approve',
  'Purchases.Invoice.Approve',
] as const;

export function authHasPurchaseInvoiceViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseInvoiceCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseInvoiceEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseInvoiceApprovePermission(auth: AuthService): boolean {
  return approveAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
