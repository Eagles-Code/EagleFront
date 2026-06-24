import { permissionsMatch } from '../permissions/permission-catalog';

function isPermissionClaimKey(key: string): boolean {
  const k = key.toLowerCase();
  return (
    k === 'permission' ||
    k === 'permissions' ||
    k.endsWith('/permission') ||
    k.endsWith('/permissions')
  );
}

function flattenPermissionClaimValue(raw: unknown): string[] {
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

/** Extracts `permission` claims from a JWT payload (no signature verification). */
export function extractJwtPermissionCodes(accessToken: string): string[] {
  const payload = decodeJwtPayload(accessToken);
  if (!payload) {
    return [];
  }

  const codes: string[] = [];
  for (const [key, raw] of Object.entries(payload)) {
    if (isPermissionClaimKey(key)) {
      codes.push(...flattenPermissionClaimValue(raw));
    }
  }
  return [...new Set(codes)];
}

export function jwtHasPermission(accessToken: string, expectedPermission: string): boolean {
  const granted = extractJwtPermissionCodes(accessToken);
  return granted.some((p) => permissionsMatch(expectedPermission, p));
}

/** True when the access token still carries permission claims (legacy JWT shape). */
export function jwtEmbedsPermissionClaims(accessToken: string): boolean {
  return extractJwtPermissionCodes(accessToken).length > 0;
}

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
