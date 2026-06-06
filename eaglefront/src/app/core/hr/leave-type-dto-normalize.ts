import type { PagedResult } from '../models/api-response.model';
import type {
  LeaveTypeDetailDto,
  LeaveTypeListItemDto,
  LeaveTypeLookupItemDto,
} from '../models/leave-type.model';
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

export function normalizeLeaveTypeListItem(raw: unknown): LeaveTypeListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    isPaid: bool(o, 'isPaid', 'IsPaid', true),
    annualBalanceDays: num(o, 'annualBalanceDays', 'AnnualBalanceDays', 0),
    description: (() => {
      const v = o['description'] ?? o['Description'];
      return v === null || v === undefined ? null : String(v);
    })(),
    allowBalanceCarryover: bool(o, 'allowBalanceCarryover', 'AllowBalanceCarryover', false),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeLeaveTypeDetail(raw: unknown): LeaveTypeDetailDto {
  return normalizeLeaveTypeListItem(raw);
}

export function normalizeLeaveTypeLookupItem(raw: unknown): LeaveTypeLookupItemDto {
  const row = normalizeLeaveTypeListItem(raw);
  return {
    publicId: row.publicId,
    code: row.code,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    isPaid: row.isPaid,
  };
}

export function normalizeLeaveTypeLookupList(raw: unknown): LeaveTypeLookupItemDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeLeaveTypeLookupItem(row));
}

export function normalizePagedLeaveTypeResult(raw: unknown): PagedResult<LeaveTypeListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeLeaveTypeListItem(row));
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
  const items = Array.isArray(rawItems)
    ? rawItems.map((row) => normalizeLeaveTypeListItem(row))
    : [];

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

export function extractCreatedLeaveTypePublicId(raw: unknown): string {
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
