import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const WAREHOUSE_RESPONSIBILITY_PERMISSIONS = {
  view: buildEaglePermissionCode('core.warehouse-responsibility', 'View'),
  create: buildEaglePermissionCode('core.warehouse-responsibility', 'Create'),
  edit: buildEaglePermissionCode('core.warehouse-responsibility', 'Edit'),
  delete: buildEaglePermissionCode('core.warehouse-responsibility', 'Delete'),
} as const;

const viewAliases = [
  WAREHOUSE_RESPONSIBILITY_PERMISSIONS.view,
  'core.warehouse-responsibility.view',
  'Core.WarehouseResponsibility.View',
] as const;

const createAliases = [
  WAREHOUSE_RESPONSIBILITY_PERMISSIONS.create,
  'core.warehouse-responsibility.create',
  'Core.WarehouseResponsibility.Create',
] as const;

const deleteAliases = [
  WAREHOUSE_RESPONSIBILITY_PERMISSIONS.delete,
  'core.warehouse-responsibility.delete',
  'Core.WarehouseResponsibility.Delete',
] as const;

export function authHasWarehouseResponsibilityViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasWarehouseResponsibilityCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasWarehouseResponsibilityDeletePermission(auth: AuthService): boolean {
  return deleteAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
