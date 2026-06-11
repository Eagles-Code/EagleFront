/** Parse API enums serialized as numbers or PascalCase strings (JsonStringEnumConverter). */
export function parseApiEnum<T extends number>(
  raw: unknown,
  nameToValue: Record<string, T>,
  defaultValue: T,
): T {
  const allowed = new Set(Object.values(nameToValue));

  if (typeof raw === 'number' && Number.isFinite(raw) && allowed.has(raw as T)) {
    return raw as T;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed in nameToValue) {
      return nameToValue[trimmed];
    }
    const n = Number(trimmed);
    if (Number.isFinite(n) && allowed.has(n as T)) {
      return n as T;
    }
  }

  return defaultValue;
}

export function pickField(raw: Record<string, unknown>, camel: string, pascal: string): unknown {
  return raw[camel] ?? raw[pascal];
}

export function tryParseApiEnum<T extends number>(
  raw: unknown,
  nameToValue: Record<string, T>,
): T | null {
  const allowed = new Set(Object.values(nameToValue));

  if (typeof raw === 'number' && Number.isFinite(raw) && allowed.has(raw as T)) {
    return raw as T;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed in nameToValue) {
      return nameToValue[trimmed];
    }
    const n = Number(trimmed);
    if (Number.isFinite(n) && allowed.has(n as T)) {
      return n as T;
    }
  }

  return null;
}
