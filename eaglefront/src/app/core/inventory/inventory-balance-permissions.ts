import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** `GET /api/inventory/balances` — see `08-INVENTORY.md` §1. */
export const INVENTORY_BALANCE_PERMISSIONS = {
  view: buildEaglePermissionCode('inventory.balance', 'View'),
  create: buildEaglePermissionCode('inventory.balance', 'Create'),
} as const;

/**
 * Codes accepted for list/view access (profile + JWT).
 * Includes lowercase API-style codes used in shell nav elsewhere (e.g. `accounting.journal.view`).
 */
export const INVENTORY_BALANCE_VIEW_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_BALANCE_PERMISSIONS.view,
  'inventory.balance.view',
  'Inventory.Balance.View',
] as const;

export const INVENTORY_BALANCE_CREATE_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_BALANCE_PERMISSIONS.create,
  'inventory.balance.create',
  'Inventory.Balance.Create',
] as const;

/** Profile and JWT (same rule as shell nav and treasury modules). */
export function authHasInventoryBalanceViewPermission(auth: AuthService): boolean {
  return INVENTORY_BALANCE_VIEW_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}

export function authHasInventoryBalanceCreatePermission(auth: AuthService): boolean {
  return INVENTORY_BALANCE_CREATE_PERMISSION_ALIASES.some(
    (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
  );
}
