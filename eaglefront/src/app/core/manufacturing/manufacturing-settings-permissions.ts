import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const MANUFACTURING_SETTINGS_PERMISSIONS = {
  view: buildEaglePermissionCode('manufacturing.settings', 'View'),
  edit: buildEaglePermissionCode('manufacturing.settings', 'Edit'),
} as const;

const viewAliases = [
  MANUFACTURING_SETTINGS_PERMISSIONS.view,
  'manufacturing.settings.view',
  'Manufacturing.Settings.View',
] as const;

const editAliases = [
  MANUFACTURING_SETTINGS_PERMISSIONS.edit,
  'manufacturing.settings.edit',
  'Manufacturing.Settings.Edit',
] as const;

function hasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasManufacturingSettingsViewPermission(auth: AuthService): boolean {
  return hasAny(auth, viewAliases);
}

export function authHasManufacturingSettingsEditPermission(auth: AuthService): boolean {
  return hasAny(auth, editAliases);
}
