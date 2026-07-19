import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const TEARDOWN_ORDER_PERMISSIONS = {
  view: buildEaglePermissionCode('mro.teardown-order', 'View'),
  create: buildEaglePermissionCode('mro.teardown-order', 'Create'),
  edit: buildEaglePermissionCode('mro.teardown-order', 'Edit'),
  approve: buildEaglePermissionCode('mro.teardown-order', 'Approve'),
  delete: buildEaglePermissionCode('mro.teardown-order', 'Delete'),
  print: buildEaglePermissionCode('mro.teardown-order', 'Print'),
  export: buildEaglePermissionCode('mro.teardown-order', 'Export'),
} as const;

const viewAliases = [
  TEARDOWN_ORDER_PERMISSIONS.view,
  'mro.teardown-order.view',
  'Mro.TeardownOrder.View',
] as const;

const createAliases = [
  TEARDOWN_ORDER_PERMISSIONS.create,
  'mro.teardown-order.create',
  'Mro.TeardownOrder.Create',
] as const;

const editAliases = [
  TEARDOWN_ORDER_PERMISSIONS.edit,
  'mro.teardown-order.edit',
  'Mro.TeardownOrder.Edit',
] as const;

const approveAliases = [
  TEARDOWN_ORDER_PERMISSIONS.approve,
  'mro.teardown-order.approve',
  'Mro.TeardownOrder.Approve',
] as const;

/** Sidebar: list + genealogy — any view-related grant. */
export const TEARDOWN_ORDER_NAV_PERMISSION_ALIASES: readonly string[] = viewAliases;

/** Sidebar: new teardown order — create or broader view access. */
export const TEARDOWN_ORDER_CREATE_NAV_PERMISSION_ALIASES: readonly string[] = [
  ...createAliases,
  ...viewAliases,
] as const;

export function authHasTeardownOrderViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasTeardownOrderCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasTeardownOrderEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasTeardownOrderApprovePermission(auth: AuthService): boolean {
  return approveAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
