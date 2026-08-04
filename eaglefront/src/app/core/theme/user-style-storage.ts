import {
  STYLE_VARIANT_STORAGE_KEY,
  normalizeStyleVariant,
  type StyleVariantId,
  type UserStyleVariantMap,
} from './style-variant.constants';

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

export function readUserStyleVariantMap(): UserStyleVariantMap {
  if (!canUseStorage()) {
    return {};
  }
  try {
    const raw = localStorage.getItem(STYLE_VARIANT_STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const map: UserStyleVariantMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof key === 'string' && key.trim()) {
        map[key.trim()] = normalizeStyleVariant(String(value));
      }
    }
    return map;
  } catch {
    return {};
  }
}

export function writeUserStyleVariant(userPublicId: string, variant: StyleVariantId): void {
  if (!canUseStorage()) {
    return;
  }
  const id = userPublicId.trim();
  if (!id) {
    return;
  }
  const map = readUserStyleVariantMap();
  map[id] = variant;
  localStorage.setItem(STYLE_VARIANT_STORAGE_KEY, JSON.stringify(map));
}

export function readStyleVariantForUser(userPublicId: string | null | undefined): StyleVariantId | null {
  const id = userPublicId?.trim();
  if (!id) {
    return null;
  }
  const map = readUserStyleVariantMap();
  return map[id] ?? null;
}

export function readGuestStyleVariant(): StyleVariantId | null {
  if (!canUseStorage()) {
    return null;
  }
  const map = readUserStyleVariantMap();
  return map['__guest__'] ?? null;
}

export function writeGuestStyleVariant(variant: StyleVariantId): void {
  writeUserStyleVariant('__guest__', variant);
}
