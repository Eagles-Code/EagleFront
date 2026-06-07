import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const HR_SETTINGS_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.settings', 'View'),
  edit: buildEaglePermissionCode('hr.settings', 'Edit'),
} as const;

export const DEDUCTION_RULE_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.attendance-deduction-rule', 'View'),
  create: buildEaglePermissionCode('hr.attendance-deduction-rule', 'Create'),
  edit: buildEaglePermissionCode('hr.attendance-deduction-rule', 'Edit'),
  delete: buildEaglePermissionCode('hr.attendance-deduction-rule', 'Delete'),
} as const;

export const MISSION_TIER_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.mission-allowance-tier', 'View'),
  create: buildEaglePermissionCode('hr.mission-allowance-tier', 'Create'),
  edit: buildEaglePermissionCode('hr.mission-allowance-tier', 'Edit'),
  delete: buildEaglePermissionCode('hr.mission-allowance-tier', 'Delete'),
} as const;

function authHasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasHrSettingsView(auth: AuthService): boolean {
  return authHasAny(auth, [HR_SETTINGS_PERMISSIONS.view, 'hr.settings.view', 'Hr.Settings.View']);
}

export function authHasHrSettingsEdit(auth: AuthService): boolean {
  return authHasAny(auth, [HR_SETTINGS_PERMISSIONS.edit, 'hr.settings.edit', 'Hr.Settings.Edit']);
}

export function authHasDeductionRulePermission(
  auth: AuthService,
  action: keyof typeof DEDUCTION_RULE_PERMISSIONS,
): boolean {
  return authHasAny(auth, [DEDUCTION_RULE_PERMISSIONS[action], `hr.attendance-deduction-rule.${action}`]);
}

export function authHasMissionTierPermission(
  auth: AuthService,
  action: keyof typeof MISSION_TIER_PERMISSIONS,
): boolean {
  return authHasAny(auth, [MISSION_TIER_PERMISSIONS[action], `hr.mission-allowance-tier.${action}`]);
}
