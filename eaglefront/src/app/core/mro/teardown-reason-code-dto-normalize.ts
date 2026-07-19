import type { PagedResult } from '../models/api-response.model';
import type {
  TeardownReasonCodeDetailDto,
  TeardownReasonCodeListItemDto,
  TeardownReasonCodeLookupItemDto,
} from './teardown-reason-code.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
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

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeTeardownReasonCodeListItem(raw: unknown): TeardownReasonCodeListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    description: (() => {
      const v = o['description'] ?? o['Description'];
      return v === null || v === undefined ? null : String(v);
    })(),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeTeardownReasonCodeDetail(raw: unknown): TeardownReasonCodeDetailDto {
  return normalizeTeardownReasonCodeListItem(raw);
}

export function normalizeTeardownReasonCodeLookupItem(raw: unknown): TeardownReasonCodeLookupItemDto {
  const row = normalizeTeardownReasonCodeListItem(raw);
  return {
    publicId: row.publicId,
    code: row.code,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
  };
}

export function normalizeTeardownReasonCodeLookupList(raw: unknown): TeardownReasonCodeLookupItemDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeTeardownReasonCodeLookupItem(row));
}

export function normalizePagedTeardownReasonCodeResult(raw: unknown): PagedResult<TeardownReasonCodeListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw)
    ? itemsRaw.map((row) => normalizeTeardownReasonCodeListItem(row))
    : [];
  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize: num(o, 'pageSize', 'PageSize', items.length),
    totalCount: num(o, 'totalCount', 'TotalCount', items.length),
    totalPages: num(o, 'totalPages', 'TotalPages', 1),
  };
}

export function extractCreatedTeardownReasonCodePublicId(raw: unknown): string | null {
  if (typeof raw === 'string') {
    return normalizeGuidString(raw) || raw;
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const id = str(o, 'publicId', 'PublicId');
    return normalizeGuidString(id) || id || null;
  }
  return null;
}
