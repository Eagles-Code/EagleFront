import type { PagedResult } from '../models/api-response.model';
import type {
  JobTitleDetailDto,
  JobTitleListItemDto,
  JobTitleLookupItemDto,
} from '../models/job-title.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s || null;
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

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function departmentFields(o: Record<string, unknown>): {
  departmentPublicId: string | null;
  departmentNameAr: string | null;
  departmentNameEn: string | null;
} {
  const nested = o['department'] ?? o['Department'];
  const nestedO =
    nested && typeof nested === 'object' ? (nested as Record<string, unknown>) : null;

  const departmentPublicId =
    strNull(o, 'departmentPublicId', 'DepartmentPublicId') ??
    (nestedO ? strNull(nestedO, 'publicId', 'PublicId') : null);

  return {
    departmentPublicId: departmentPublicId
      ? normalizeGuidString(departmentPublicId) || departmentPublicId
      : null,
    departmentNameAr:
      strNull(o, 'departmentNameAr', 'DepartmentNameAr') ??
      (nestedO ? strNull(nestedO, 'nameAr', 'NameAr') : null),
    departmentNameEn:
      strNull(o, 'departmentNameEn', 'DepartmentNameEn') ??
      (nestedO ? strNull(nestedO, 'nameEn', 'NameEn') : null),
  };
}

export function normalizeJobTitleListItem(raw: unknown): JobTitleListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const dept = departmentFields(o);
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    isActive: bool(o, 'isActive', 'IsActive', true),
    employeeCount: numNull(o, 'employeeCount', 'EmployeeCount'),
    ...dept,
  };
}

export function normalizeJobTitleDetail(raw: unknown): JobTitleDetailDto {
  return normalizeJobTitleListItem(raw);
}

export function normalizeJobTitleLookupItem(raw: unknown): JobTitleLookupItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
  };
}

export function normalizeJobTitleLookupList(raw: unknown): JobTitleLookupItemDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeJobTitleLookupItem(row));
}

export function normalizePagedJobTitleResult(raw: unknown): PagedResult<JobTitleListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeJobTitleListItem(row));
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
    ? rawItems.map((row) => normalizeJobTitleListItem(row))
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

export function extractCreatedJobTitlePublicId(raw: unknown): string {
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
