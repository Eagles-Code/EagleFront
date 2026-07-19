import type { CurrentUser, RoleSummary } from '../models/identity.model';

/**
 * Normalizes `identity/me` (and cached snapshot) `roles` payloads:
 * - `RoleSummary[]` as documented
 * - `string[]` role codes
 * - objects with `RolePublicId` / `PublicId` (PascalCase JSON)
 */
export function normalizeRoleSummaries(raw: unknown): RoleSummary[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [];
  }
  const out: RoleSummary[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (typeof item === 'string') {
      const code = item.trim();
      if (code) {
        out.push({
          rolePublicId: `code:${code}`,
          code,
          nameAr: code,
          nameEn: code,
        });
      }
      continue;
    }
    if (!item || typeof item !== 'object') {
      continue;
    }
    const o = item as Record<string, unknown>;
    const code = String(o['code'] ?? o['Code'] ?? '').trim();
    const idRaw = o['rolePublicId'] ?? o['RolePublicId'] ?? o['publicId'] ?? o['PublicId'];
    const id =
      idRaw != null && String(idRaw).trim() && String(idRaw) !== 'undefined'
        ? String(idRaw).trim()
        : code
          ? `code:${code}`
          : `idx:${i}`;
    const nameAr = String(o['nameAr'] ?? o['NameAr'] ?? '').trim() || code || '—';
    const nameEn = String(o['nameEn'] ?? o['NameEn'] ?? '').trim() || code || '—';
    out.push({
      rolePublicId: id,
      code: code || id,
      nameAr,
      nameEn,
    });
  }
  return out;
}

/** Returns a shallow copy of the user with `roles` normalized for UI and storage. */
export function withNormalizedRoles(user: CurrentUser): CurrentUser {
  const raw = user as CurrentUser & { Roles?: unknown };
  return {
    ...user,
    roles: normalizeRoleSummaries(user.roles ?? raw.Roles),
  };
}
