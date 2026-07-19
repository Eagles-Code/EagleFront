import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';
import { WORK_CENTER_PERMISSIONS } from './work-center-permissions';

export const BOM_PERMISSIONS = {
  view: buildEaglePermissionCode('manufacturing.bom', 'View'),
  create: buildEaglePermissionCode('manufacturing.bom', 'Create'),
  edit: buildEaglePermissionCode('manufacturing.bom', 'Edit'),
  delete: buildEaglePermissionCode('manufacturing.bom', 'Delete'),
  approve: buildEaglePermissionCode('manufacturing.bom', 'Approve'),
} as const;

const viewAliases = [
  BOM_PERMISSIONS.view,
  'manufacturing.bom.view',
  'Manufacturing.Bom.View',
] as const;

/** Sidebar nav — accept API / JWT / UI permission variants; also show when user has work-center access. */
export const BOM_NAV_PERMISSION_ALIASES: readonly string[] = [
  ...viewAliases,
  WORK_CENTER_PERMISSIONS.view,
  'manufacturing.work-center.view',
  'Manufacturing.WorkCenter.View',
];

const createAliases = [
  BOM_PERMISSIONS.create,
  'manufacturing.bom.create',
  'Manufacturing.Bom.Create',
] as const;

const editAliases = [
  BOM_PERMISSIONS.edit,
  'manufacturing.bom.edit',
  'Manufacturing.Bom.Edit',
] as const;

const deleteAliases = [
  BOM_PERMISSIONS.delete,
  'manufacturing.bom.delete',
  'Manufacturing.Bom.Delete',
] as const;

const approveAliases = [
  BOM_PERMISSIONS.approve,
  'manufacturing.bom.approve',
  'Manufacturing.Bom.Approve',
] as const;

function hasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasBomViewPermission(auth: AuthService): boolean {
  return hasAny(auth, viewAliases);
}

export function authHasBomCreatePermission(auth: AuthService): boolean {
  return hasAny(auth, createAliases);
}

export function authHasBomEditPermission(auth: AuthService): boolean {
  return hasAny(auth, editAliases);
}

export function authHasBomDeletePermission(auth: AuthService): boolean {
  return hasAny(auth, deleteAliases);
}

export function authHasBomApprovePermission(auth: AuthService): boolean {
  return hasAny(auth, approveAliases);
}
