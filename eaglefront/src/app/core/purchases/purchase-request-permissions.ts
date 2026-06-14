import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const PURCHASE_REQUEST_PERMISSIONS = {
  view: buildEaglePermissionCode('purchases.purchase-request', 'View'),
  create: buildEaglePermissionCode('purchases.purchase-request', 'Create'),
  edit: buildEaglePermissionCode('purchases.purchase-request', 'Edit'),
  approve: buildEaglePermissionCode('purchases.purchase-request', 'Approve'),
} as const;

const viewAliases = [
  PURCHASE_REQUEST_PERMISSIONS.view,
  'purchases.purchase-request.view',
  'Purchases.PurchaseRequest.View',
] as const;

const createAliases = [
  PURCHASE_REQUEST_PERMISSIONS.create,
  'purchases.purchase-request.create',
  'Purchases.PurchaseRequest.Create',
] as const;

const editAliases = [
  PURCHASE_REQUEST_PERMISSIONS.edit,
  'purchases.purchase-request.edit',
  'Purchases.PurchaseRequest.Edit',
] as const;

const approveAliases = [
  PURCHASE_REQUEST_PERMISSIONS.approve,
  'purchases.purchase-request.approve',
  'Purchases.PurchaseRequest.Approve',
] as const;

export function authHasPurchaseRequestViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseRequestCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseRequestEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasPurchaseRequestApprovePermission(auth: AuthService): boolean {
  return approveAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
