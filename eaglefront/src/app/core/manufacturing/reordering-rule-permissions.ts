import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const REORDERING_RULE_PERMISSIONS = {
  view: buildEaglePermissionCode('manufacturing.reordering-rule', 'View'),
  create: buildEaglePermissionCode('manufacturing.reordering-rule', 'Create'),
  edit: buildEaglePermissionCode('manufacturing.reordering-rule', 'Edit'),
  delete: buildEaglePermissionCode('manufacturing.reordering-rule', 'Delete'),
} as const;

const viewAliases = [
  REORDERING_RULE_PERMISSIONS.view,
  'manufacturing.reordering-rule.view',
  'Manufacturing.ReorderingRule.View',
] as const;

const createAliases = [
  REORDERING_RULE_PERMISSIONS.create,
  'manufacturing.reordering-rule.create',
  'Manufacturing.ReorderingRule.Create',
] as const;

const editAliases = [
  REORDERING_RULE_PERMISSIONS.edit,
  'manufacturing.reordering-rule.edit',
  'Manufacturing.ReorderingRule.Edit',
] as const;

const deleteAliases = [
  REORDERING_RULE_PERMISSIONS.delete,
  'manufacturing.reordering-rule.delete',
  'Manufacturing.ReorderingRule.Delete',
] as const;

/** Sidebar nav — accept API / JWT / UI permission code variants. */
export const REORDERING_RULE_NAV_PERMISSION_ALIASES: readonly string[] = [
  ...viewAliases,
];

function hasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasReorderingRuleViewPermission(auth: AuthService): boolean {
  return hasAny(auth, viewAliases);
}

export function authHasReorderingRuleCreatePermission(auth: AuthService): boolean {
  return hasAny(auth, createAliases);
}

export function authHasReorderingRuleEditPermission(auth: AuthService): boolean {
  return hasAny(auth, editAliases);
}

export function authHasReorderingRuleDeletePermission(auth: AuthService): boolean {
  return hasAny(auth, deleteAliases);
}
