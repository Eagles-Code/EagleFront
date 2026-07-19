function decodeJwtPayload(accessToken: string): Record<string, unknown> | null {
  const parts = accessToken.split('.');
  if (parts.length < 2) {
    return null;
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const json = atob(padded);
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function flattenRoleClaimValue(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw
      .split(/[,;\s]+/)
      .map((v) => v.trim())
      .filter(Boolean);
  }
  return [];
}

function isRoleClaimKey(key: string): boolean {
  const k = key.toLowerCase();
  return (
    k === 'role' ||
    k === 'roles' ||
    k.endsWith('/role') ||
    k.endsWith('/roles') ||
    k.includes('identity/claims/role')
  );
}

/** Extracts role codes from JWT claims (no signature verification). */
export function extractJwtRoleCodes(accessToken: string): string[] {
  const payload = decodeJwtPayload(accessToken);
  if (!payload) {
    return [];
  }

  const codes: string[] = [];
  for (const [key, raw] of Object.entries(payload)) {
    if (isRoleClaimKey(key)) {
      codes.push(...flattenRoleClaimValue(raw));
    }
  }
  return [...new Set(codes.map((c) => c.trim()).filter(Boolean))];
}

export function jwtHasRole(accessToken: string, roleCode: string): boolean {
  const want = roleCode.trim().toUpperCase();
  if (!want) {
    return false;
  }
  return extractJwtRoleCodes(accessToken).some((r) => r.trim().toUpperCase() === want);
}
