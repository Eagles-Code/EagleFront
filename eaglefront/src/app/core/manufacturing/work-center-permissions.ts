import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const WORK_CENTER_PERMISSIONS = {
  view: buildEaglePermissionCode('manufacturing.work-center', 'View'),
  create: buildEaglePermissionCode('manufacturing.work-center', 'Create'),
  edit: buildEaglePermissionCode('manufacturing.work-center', 'Edit'),
  delete: buildEaglePermissionCode('manufacturing.work-center', 'Delete'),
} as const;

const viewAliases = [
  WORK_CENTER_PERMISSIONS.view,
  'manufacturing.work-center.view',
  'Manufacturing.WorkCenter.View',
] as const;

const createAliases = [
  WORK_CENTER_PERMISSIONS.create,
  'manufacturing.work-center.create',
  'Manufacturing.WorkCenter.Create',
] as const;

const editAliases = [
  WORK_CENTER_PERMISSIONS.edit,
  'manufacturing.work-center.edit',
  'Manufacturing.WorkCenter.Edit',
] as const;

const deleteAliases = [
  WORK_CENTER_PERMISSIONS.delete,
  'manufacturing.work-center.delete',
  'Manufacturing.WorkCenter.Delete',
] as const;

function hasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasWorkCenterViewPermission(auth: AuthService): boolean {
  return hasAny(auth, viewAliases);
}

export function authHasWorkCenterCreatePermission(auth: AuthService): boolean {
  return hasAny(auth, createAliases);
}

export function authHasWorkCenterEditPermission(auth: AuthService): boolean {
  return hasAny(auth, editAliases);
}

export function authHasWorkCenterDeletePermission(auth: AuthService): boolean {
  return hasAny(auth, deleteAliases);
}
