import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';
import {
  INVENTORY_BALANCE_CREATE_PERMISSION_ALIASES,
  INVENTORY_BALANCE_VIEW_PERMISSION_ALIASES,
} from './inventory-balance-permissions';
import { INVENTORY_MOVEMENT_PERMISSIONS } from './inventory-movement-permissions';

/** Read `InventorySerials` ledger — `GET /api/inventory/serials` (08-INVENTORY §7). */
export const INVENTORY_SERIAL_PERMISSIONS = {
  view: buildEaglePermissionCode('inventory.serial', 'View'),
} as const;

export const INVENTORY_SERIAL_VIEW_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_SERIAL_PERMISSIONS.view,
  'inventory.serial.view',
  'Inventory.Serial.View',
  ...INVENTORY_BALANCE_VIEW_PERMISSION_ALIASES,
  INVENTORY_MOVEMENT_PERMISSIONS.view,
  'Inventory.Movement.View',
] as const;

export function authHasInventorySerialViewPermission(auth: AuthService): boolean {
  return INVENTORY_SERIAL_VIEW_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}

export function authHasInventorySerialRegisterPermission(auth: AuthService): boolean {
  return INVENTORY_BALANCE_CREATE_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}
