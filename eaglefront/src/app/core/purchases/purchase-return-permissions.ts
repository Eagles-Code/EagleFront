import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const PURCHASE_RETURN_PERMISSIONS = {
  view: buildEaglePermissionCode('purchases.return', 'View'),
  create: buildEaglePermissionCode('purchases.return', 'Create'),
  edit: buildEaglePermissionCode('purchases.return', 'Edit'),
  approve: buildEaglePermissionCode('purchases.return', 'Approve'),
  delete: buildEaglePermissionCode('purchases.return', 'Delete'),
  print: buildEaglePermissionCode('purchases.return', 'Print'),
} as const;

const viewAliases = [
  PURCHASE_RETURN_PERMISSIONS.view,
  'purchases.return.view',
  'Purchases.Return.View',
] as const;

const createAliases = [
  PURCHASE_RETURN_PERMISSIONS.create,
  'purchases.return.create',
  'Purchases.Return.Create',
] as const;

const editAliases = [
  PURCHASE_RETURN_PERMISSIONS.edit,
  'purchases.return.edit',
  'Purchases.Return.Edit',
] as const;

const approveAliases = [
  PURCHASE_RETURN_PERMISSIONS.approve,
  'purchases.return.approve',
  'Purchases.Return.Approve',
] as const;

const deleteAliases = [
  PURCHASE_RETURN_PERMISSIONS.delete,
  'purchases.return.delete',
  'Purchases.Return.Delete',
] as const;

const printAliases = [
  PURCHASE_RETURN_PERMISSIONS.print,
  'purchases.return.print',
  'Purchases.Return.Print',
] as const;

export function authHasPurchaseReturnViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseReturnCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseReturnEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseReturnApprovePermission(auth: AuthService): boolean {
  return approveAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseReturnDeletePermission(auth: AuthService): boolean {
  return deleteAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseReturnPrintPermission(auth: AuthService): boolean {
  return printAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
