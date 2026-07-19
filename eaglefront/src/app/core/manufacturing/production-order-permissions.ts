import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const PRODUCTION_ORDER_PERMISSIONS = {
  view: buildEaglePermissionCode('manufacturing.production-order', 'View'),
  create: buildEaglePermissionCode('manufacturing.production-order', 'Create'),
  edit: buildEaglePermissionCode('manufacturing.production-order', 'Edit'),
  delete: buildEaglePermissionCode('manufacturing.production-order', 'Delete'),
  approve: buildEaglePermissionCode('manufacturing.production-order', 'Approve'),
} as const;

const viewAliases = [
  PRODUCTION_ORDER_PERMISSIONS.view,
  'manufacturing.production-order.view',
  'Manufacturing.ProductionOrder.View',
] as const;

const createAliases = [
  PRODUCTION_ORDER_PERMISSIONS.create,
  'manufacturing.production-order.create',
  'Manufacturing.ProductionOrder.Create',
] as const;

const editAliases = [
  PRODUCTION_ORDER_PERMISSIONS.edit,
  'manufacturing.production-order.edit',
  'Manufacturing.ProductionOrder.Edit',
] as const;

const deleteAliases = [
  PRODUCTION_ORDER_PERMISSIONS.delete,
  'manufacturing.production-order.delete',
  'Manufacturing.ProductionOrder.Delete',
] as const;

const approveAliases = [
  PRODUCTION_ORDER_PERMISSIONS.approve,
  'manufacturing.production-order.approve',
  'Manufacturing.ProductionOrder.Approve',
] as const;

function hasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasProductionOrderViewPermission(auth: AuthService): boolean {
  return hasAny(auth, viewAliases);
}

export function authHasProductionOrderCreatePermission(auth: AuthService): boolean {
  return hasAny(auth, createAliases);
}

export function authHasProductionOrderEditPermission(auth: AuthService): boolean {
  return hasAny(auth, editAliases);
}

export function authHasProductionOrderDeletePermission(auth: AuthService): boolean {
  return hasAny(auth, deleteAliases);
}

export function authHasProductionOrderApprovePermission(auth: AuthService): boolean {
  return hasAny(auth, approveAliases);
}
