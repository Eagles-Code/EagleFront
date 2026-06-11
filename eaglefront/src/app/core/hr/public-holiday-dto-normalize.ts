import type { PagedResult } from '../models/api-response.model';
import type { PublicHolidayDetailDto, PublicHolidayListItemDto } from '../models/public-holiday.model';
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

function nullableStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v);
}

export function normalizePublicHolidayListItem(raw: unknown): PublicHolidayListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const branchPublicIdRaw = nullableStr(o, 'branchPublicId', 'BranchPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    fromDate: str(o, 'fromDate', 'FromDate'),
    toDate: str(o, 'toDate', 'ToDate'),
    isPaid: bool(o, 'isPaid', 'IsPaid', true),
    isActive: bool(o, 'isActive', 'IsActive', true),
    branchPublicId: branchPublicIdRaw ? normalizeGuidString(branchPublicIdRaw) || branchPublicIdRaw : null,
    branchNameAr: nullableStr(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: nullableStr(o, 'branchNameEn', 'BranchNameEn'),
    scopeLabel: str(o, 'scopeLabel', 'ScopeLabel') || 'company',
  };
}

export function normalizePublicHolidayDetail(raw: unknown): PublicHolidayDetailDto {
  return normalizePublicHolidayListItem(raw);
}

export function normalizePagedPublicHolidayResult(raw: unknown): PagedResult<PublicHolidayListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizePublicHolidayListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizePublicHolidayListItem(row)) : [];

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

export function extractCreatedPublicHolidayPublicId(raw: unknown): string {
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
