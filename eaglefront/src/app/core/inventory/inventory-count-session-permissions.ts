import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const INVENTORY_COUNT_PERMISSIONS = {
  view: buildEaglePermissionCode('inventory.count', 'View'),
  create: buildEaglePermissionCode('inventory.count', 'Create'),
  edit: buildEaglePermissionCode('inventory.count', 'Edit'),
  delete: buildEaglePermissionCode('inventory.count', 'Delete'),
} as const;

export const INVENTORY_COUNT_VIEW_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_COUNT_PERMISSIONS.view,
  'inventory.count.view',
  'Inventory.Count.View',
] as const;

export const INVENTORY_COUNT_CREATE_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_COUNT_PERMISSIONS.create,
  'inventory.count.create',
  'Inventory.Count.Create',
] as const;

export const INVENTORY_COUNT_EDIT_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_COUNT_PERMISSIONS.edit,
  'inventory.count.edit',
  'Inventory.Count.Edit',
] as const;

/** Sidebar: show when the user can access count sessions in any way (not only View). */
export const INVENTORY_COUNT_NAV_PERMISSION_ALIASES: readonly string[] = [
  ...INVENTORY_COUNT_VIEW_PERMISSION_ALIASES,
  ...INVENTORY_COUNT_CREATE_PERMISSION_ALIASES,
  ...INVENTORY_COUNT_EDIT_PERMISSION_ALIASES,
] as const;

export const INVENTORY_COUNT_DELETE_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_COUNT_PERMISSIONS.delete,
  'inventory.count.delete',
  'Inventory.Count.Delete',
] as const;

export function authHasInventoryCountViewPermission(auth: AuthService): boolean {
  return INVENTORY_COUNT_VIEW_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}

export function authHasInventoryCountCreatePermission(auth: AuthService): boolean {
  return INVENTORY_COUNT_CREATE_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}

export function authHasInventoryCountEditPermission(auth: AuthService): boolean {
  return INVENTORY_COUNT_EDIT_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}

export function authHasInventoryCountDeletePermission(auth: AuthService): boolean {
  return INVENTORY_COUNT_DELETE_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}
