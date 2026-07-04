import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** `GET /api/inventory/movements` — see `08-INVENTORY.md` §3. */
export const INVENTORY_MOVEMENT_PERMISSIONS = {
  view: buildEaglePermissionCode('inventory.movement', 'View'),
  create: buildEaglePermissionCode('inventory.movement', 'Create'),
  approve: buildEaglePermissionCode('inventory.movement', 'Approve'),
} as const;

export const INVENTORY_MOVEMENT_VIEW_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_MOVEMENT_PERMISSIONS.view,
  'inventory.movement.view',
  'Inventory.Movement.View',
] as const;

/** Nav for damage/expiry write-offs (list/create/post). */
export const INVENTORY_WRITE_OFF_NAV_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_MOVEMENT_PERMISSIONS.view,
  INVENTORY_MOVEMENT_PERMISSIONS.create,
  'inventory.movement.view',
  'inventory.movement.create',
  'Inventory.Movement.View',
  'Inventory.Movement.Create',
] as const;

export function authHasInventoryMovementViewPermission(auth: AuthService): boolean {
  return INVENTORY_MOVEMENT_VIEW_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}
