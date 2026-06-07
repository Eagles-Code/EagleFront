import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const STOCK_REQUEST_PERMISSIONS = {
  view: buildEaglePermissionCode('inventory.stock-request', 'View'),
  create: buildEaglePermissionCode('inventory.stock-request', 'Create'),
  edit: buildEaglePermissionCode('inventory.stock-request', 'Edit'),
} as const;

const viewAliases = [
  STOCK_REQUEST_PERMISSIONS.view,
  'inventory.stock-request.view',
  'Inventory.StockRequest.View',
] as const;

const createAliases = [
  STOCK_REQUEST_PERMISSIONS.create,
  'inventory.stock-request.create',
  'Inventory.StockRequest.Create',
] as const;

const editAliases = [
  STOCK_REQUEST_PERMISSIONS.edit,
  'inventory.stock-request.edit',
  'Inventory.StockRequest.Edit',
] as const;

export function authHasStockRequestViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasStockRequestCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasStockRequestEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
