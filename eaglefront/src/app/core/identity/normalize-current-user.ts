import type { CurrentUser } from '../models/identity.model';
import { normalizeRoleSummaries } from './normalize-role-summaries';

function readStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((v) => String(v).trim()).filter(Boolean);
}

/**
 * Normalizes `/identity/me` and cached snapshots:
 * - camelCase + PascalCase property names
 * - role codes as `string[]` or `RoleSummary[]`
 */
export function normalizeCurrentUser(user: CurrentUser): CurrentUser {
  const raw = user as CurrentUser & {
    Roles?: unknown;
    Permissions?: unknown;
  };

  const rolesRaw = user.roles ?? raw.Roles;
  const permissionsRaw = user.permissions ?? raw.Permissions;

  return {
    ...user,
    roles: normalizeRoleSummaries(rolesRaw),
    permissions: readStringList(permissionsRaw),
  };
}
