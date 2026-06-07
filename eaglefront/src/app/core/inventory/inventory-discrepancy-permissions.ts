import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const INVENTORY_DISCREPANCY_PERMISSIONS = {
  view: buildEaglePermissionCode('inventory.discrepancy', 'View'),
  edit: buildEaglePermissionCode('inventory.discrepancy', 'Edit'),
} as const;

const viewAliases = [
  INVENTORY_DISCREPANCY_PERMISSIONS.view,
  'inventory.discrepancy.view',
  'Inventory.Discrepancy.View',
] as const;

export function authHasInventoryDiscrepancyViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
