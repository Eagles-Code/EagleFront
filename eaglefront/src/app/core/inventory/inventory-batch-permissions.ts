import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const INVENTORY_BATCH_PERMISSIONS = {
  view: buildEaglePermissionCode('inventory.batch', 'View'),
  create: buildEaglePermissionCode('inventory.batch', 'Create'),
  edit: buildEaglePermissionCode('inventory.batch', 'Edit'),
} as const;

export const INVENTORY_BATCH_VIEW_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_BATCH_PERMISSIONS.view,
  'inventory.batch.view',
  'Inventory.Batch.View',
] as const;

export const INVENTORY_BATCH_CREATE_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_BATCH_PERMISSIONS.create,
  'inventory.batch.create',
  'Inventory.Batch.Create',
] as const;

export const INVENTORY_BATCH_EDIT_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_BATCH_PERMISSIONS.edit,
  'inventory.batch.edit',
  'Inventory.Batch.Edit',
] as const;

export function authHasInventoryBatchViewPermission(auth: AuthService): boolean {
  return INVENTORY_BATCH_VIEW_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}

export function authHasInventoryBatchCreatePermission(auth: AuthService): boolean {
  return INVENTORY_BATCH_CREATE_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}

export function authHasInventoryBatchEditPermission(auth: AuthService): boolean {
  return INVENTORY_BATCH_EDIT_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}
