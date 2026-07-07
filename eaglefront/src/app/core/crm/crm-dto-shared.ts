import { normalizeGuidString } from '../organizations/organization-dto-normalize';

export function crmStr(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

export function crmStrNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s ? normalizeGuidString(s) || s : null;
}

export function crmBool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return defaultValue;
  }
  if (typeof v === 'boolean') {
    return v;
  }
  if (typeof v === 'string') {
    return v.toLowerCase() === 'true';
  }
  return Boolean(v);
}

export function crmNum(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

/** Maps API string enums (JsonStringEnumConverter) or numeric values to a numeric enum value. */
export function crmEnumNum(
  o: Record<string, unknown>,
  camel: string,
  pascal: string,
  nameMap: Record<string, number>,
  fallback: number,
): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    return v;
  }
  if (typeof v === 'string') {
    const trimmed = v.trim();
    const asNum = Number(trimmed);
    if (Number.isFinite(asNum)) {
      return asNum;
    }
    const mapped = nameMap[trimmed];
    if (mapped !== undefined) {
      return mapped;
    }
  }
  return fallback;
}

export function crmEnumNumOrNull(
  o: Record<string, unknown>,
  camel: string,
  pascal: string,
  nameMap: Record<string, number>,
): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  if (typeof v === 'number' && Number.isFinite(v)) {
    return v;
  }
  if (typeof v === 'string') {
    const trimmed = v.trim();
    const asNum = Number(trimmed);
    if (Number.isFinite(asNum)) {
      return asNum;
    }
    const mapped = nameMap[trimmed];
    if (mapped !== undefined) {
      return mapped;
    }
  }
  return null;
}

export function crmNumOrNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function crmDateOrNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v);
}

export function crmRowVersion(o: Record<string, unknown>): string | null {
  const v = o['rowVersion'] ?? o['RowVersion'];
  if (v === null || v === undefined) {
    return null;
  }
  if (typeof v === 'string') {
    return v;
  }
  if (Array.isArray(v) || v instanceof Uint8Array) {
    return btoa(String.fromCharCode(...new Uint8Array(v as ArrayLike<number>)));
  }
  return String(v);
}

export function crmAsRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

export function normalizePagedCrmResult<T>(raw: unknown, mapItem: (row: unknown) => T) {
  if (Array.isArray(raw)) {
    const items = raw.map(mapItem);
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }
  const o = crmAsRecord(raw);
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems) ? rawItems.map(mapItem) : [];
  const pageSize = crmNum(o, 'pageSize', 'PageSize', 10);
  const totalCount = crmNum(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = crmNum(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }
  return {
    items,
    pageNumber: crmNum(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}
