import type { PagedResult } from '../models/api-response.model';
import { PriceType } from '../models/price-list.model';
import type {
  PriceListDetailDto,
  PriceListListItemDto,
  PriceListLookupItem,
} from '../models/price-list.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strOrNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || String(v).trim() === '') {
    return null;
  }
  const s = String(v).trim();
  return normalizeGuidString(s) || s;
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
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function priceType(o: Record<string, unknown>): PriceType {
  const v = o['priceType'] ?? o['PriceType'];
  const n = typeof v === 'number' ? v : Number(v);
  if (Number.isFinite(n) && n >= 1 && n <= 6) {
    return n as PriceType;
  }
  return PriceType.Retail;
}

function dateOnly(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || String(v).trim() === '') {
    return null;
  }
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.slice(0, 10);
  }
  return s;
}

export function normalizePriceListListItem(raw: unknown): PriceListListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const branchRaw = o['branchPublicId'] ?? o['BranchPublicId'];
  let branchPublicId: string | null = null;
  if (branchRaw !== null && branchRaw !== undefined && String(branchRaw).trim() !== '') {
    const b = String(branchRaw).trim();
    branchPublicId = normalizeGuidString(b) || b;
  }
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    priceType: priceType(o),
    branchPublicId,
    isDefault: bool(o, 'isDefault', 'IsDefault', false),
    startDate: dateOnly(o, 'startDate', 'StartDate'),
    endDate: dateOnly(o, 'endDate', 'EndDate'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizePriceListDetail(raw: unknown): PriceListDetailDto {
  return normalizePriceListListItem(raw);
}

export function normalizePriceListLookupItem(raw: unknown): PriceListLookupItem {
  const row = normalizePriceListListItem(raw);
  return {
    publicId: row.publicId,
    code: row.code,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    priceType: row.priceType,
    branchPublicId: row.branchPublicId,
    isDefault: row.isDefault,
  };
}

export function normalizePagedPriceListResult(raw: unknown): PagedResult<PriceListListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizePriceListListItem(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }

  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizePriceListListItem(row)) : [];

  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }

  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizePriceListLookupList(raw: unknown): PriceListLookupItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizePriceListLookupItem(row));
}

export function extractCreatedPublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const pid = str(o, 'publicId', 'PublicId') || str(o, 'value', 'Value');
    if (pid) {
      return normalizeGuidString(pid) || pid;
    }
  }
  return '';
}
