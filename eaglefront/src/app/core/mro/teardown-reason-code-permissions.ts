import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const TEARDOWN_REASON_CODE_PERMISSIONS = {
  view: buildEaglePermissionCode('mro.teardown-reason-code', 'View'),
  create: buildEaglePermissionCode('mro.teardown-reason-code', 'Create'),
  edit: buildEaglePermissionCode('mro.teardown-reason-code', 'Edit'),
  delete: buildEaglePermissionCode('mro.teardown-reason-code', 'Delete'),
} as const;

const viewAliases = [
  TEARDOWN_REASON_CODE_PERMISSIONS.view,
  'mro.teardown-reason-code.view',
  'Mro.TeardownReasonCode.View',
] as const;

const createAliases = [
  TEARDOWN_REASON_CODE_PERMISSIONS.create,
  'mro.teardown-reason-code.create',
  'Mro.TeardownReasonCode.Create',
] as const;

const editAliases = [
  TEARDOWN_REASON_CODE_PERMISSIONS.edit,
  'mro.teardown-reason-code.edit',
  'Mro.TeardownReasonCode.Edit',
] as const;

const deleteAliases = [
  TEARDOWN_REASON_CODE_PERMISSIONS.delete,
  'mro.teardown-reason-code.delete',
  'Mro.TeardownReasonCode.Delete',
] as const;

export const TEARDOWN_REASON_CODE_NAV_PERMISSION_ALIASES: readonly string[] = viewAliases;

export function authHasTeardownReasonCodeViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasTeardownReasonCodeCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasTeardownReasonCodeEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasTeardownReasonCodeDeletePermission(auth: AuthService): boolean {
  return deleteAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
