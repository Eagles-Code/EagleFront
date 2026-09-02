import type { AuthService } from '../auth/auth.service';
import { authCanPrintReport } from '../print-export/print-export-permissions';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';
import {
  INVENTORY_TRANSFER_VIEW_PERMISSION_ALIASES,
  authHasInventoryTransferViewPermission,
} from './inventory-transfer-permissions';

const INVENTORY_IN_TRANSIT_RESOURCE = 'inventory.in-transit';

export const INVENTORY_IN_TRANSIT_PERMISSIONS = {
  view: buildEaglePermissionCode('inventory.in-transit', 'View'),
} as const;

export const INVENTORY_IN_TRANSIT_VIEW_PERMISSION_ALIASES: readonly string[] = [
  INVENTORY_IN_TRANSIT_PERMISSIONS.view,
  'inventory.in-transit.view',
  'Inventory.InTransit.View',
  ...INVENTORY_TRANSFER_VIEW_PERMISSION_ALIASES,
] as const;

export function authHasInventoryInTransitViewPermission(auth: AuthService): boolean {
  return (
    INVENTORY_IN_TRANSIT_VIEW_PERMISSION_ALIASES.some(
      (code) => auth.hasPermission(code) || auth.tokenHasPermission(code),
    ) || authHasInventoryTransferViewPermission(auth)
  );
}

export function authCanPrintInventoryInTransitReport(auth: AuthService): boolean {
  return (
    authHasInventoryInTransitViewPermission(auth) ||
    authCanPrintReport(auth, INVENTORY_IN_TRANSIT_RESOURCE)
  );
}
