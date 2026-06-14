import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const PURCHASE_ORDER_PERMISSIONS = {
  view: buildEaglePermissionCode('purchases.purchase-order', 'View'),
  create: buildEaglePermissionCode('purchases.purchase-order', 'Create'),
  edit: buildEaglePermissionCode('purchases.purchase-order', 'Edit'),
  approve: buildEaglePermissionCode('purchases.purchase-order', 'Approve'),
} as const;

const viewAliases = [
  PURCHASE_ORDER_PERMISSIONS.view,
  'purchases.purchase-order.view',
  'Purchases.PurchaseOrder.View',
] as const;

const createAliases = [
  PURCHASE_ORDER_PERMISSIONS.create,
  'purchases.purchase-order.create',
  'Purchases.PurchaseOrder.Create',
] as const;

const editAliases = [
  PURCHASE_ORDER_PERMISSIONS.edit,
  'purchases.purchase-order.edit',
  'Purchases.PurchaseOrder.Edit',
] as const;

const approveAliases = [
  PURCHASE_ORDER_PERMISSIONS.approve,
  'purchases.purchase-order.approve',
  'Purchases.PurchaseOrder.Approve',
] as const;

export function authHasPurchaseOrderViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseOrderCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseOrderEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseOrderApprovePermission(auth: AuthService): boolean {
  return approveAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
