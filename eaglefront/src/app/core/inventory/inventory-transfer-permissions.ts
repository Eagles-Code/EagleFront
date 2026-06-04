import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const INVENTORY_TRANSFER_PERMISSIONS = {
  view: buildEaglePermissionCode('inventory.transfer', 'View'),
  create: buildEaglePermissionCode('inventory.transfer', 'Create'),
  edit: buildEaglePermissionCode('inventory.transfer', 'Edit'),
  delete: buildEaglePermissionCode('inventory.transfer', 'Delete'),
} as const;

export const INVENTORY_TRANSFER_VIEW_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_TRANSFER_PERMISSIONS.view,
  'inventory.transfer.view',
  'Inventory.Transfer.View',
] as const;

export const INVENTORY_TRANSFER_CREATE_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_TRANSFER_PERMISSIONS.create,
  'inventory.transfer.create',
  'Inventory.Transfer.Create',
] as const;

export const INVENTORY_TRANSFER_EDIT_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_TRANSFER_PERMISSIONS.edit,
  'inventory.transfer.edit',
  'Inventory.Transfer.Edit',
] as const;

export function authHasInventoryTransferViewPermission(auth: AuthService): boolean {
  return INVENTORY_TRANSFER_VIEW_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}

export function authHasInventoryTransferCreatePermission(auth: AuthService): boolean {
  return INVENTORY_TRANSFER_CREATE_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}

export function authHasInventoryTransferEditPermission(auth: AuthService): boolean {
  return INVENTORY_TRANSFER_EDIT_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}
