import type { PagedResult } from '../models/api-response.model';
import type {
  DepartmentDetailDto,
  DepartmentListItemDto,
  DepartmentLookupItemDto,
} from '../models/department.model';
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

function branchFields(o: Record<string, unknown>): {
  branchPublicId: string | null;
  branchNameAr: string | null;
  branchNameEn: string | null;
} {
  const nested = o['branch'] ?? o['Branch'];
  const nestedO =
    nested && typeof nested === 'object' ? (nested as Record<string, unknown>) : null;

  const branchPublicId =
    strNull(o, 'branchPublicId', 'BranchPublicId') ??
    (nestedO ? strNull(nestedO, 'publicId', 'PublicId') : null);

  return {
    branchPublicId: branchPublicId
      ? normalizeGuidString(branchPublicId) || branchPublicId
      : null,
    branchNameAr:
      strNull(o, 'branchNameAr', 'BranchNameAr') ?? (nestedO ? strNull(nestedO, 'nameAr', 'NameAr') : null),
    branchNameEn:
      strNull(o, 'branchNameEn', 'BranchNameEn') ?? (nestedO ? strNull(nestedO, 'nameEn', 'NameEn') : null),
  };
}

export function normalizeDepartmentListItem(raw: unknown): DepartmentListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const branch = branchFields(o);
  const costCenterRaw = strNull(o, 'costCenterPublicId', 'CostCenterPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    costCenterPublicId: costCenterRaw ? normalizeGuidString(costCenterRaw) || costCenterRaw : null,
    isActive: bool(o, 'isActive', 'IsActive', true),
    employeeCount: numNull(o, 'employeeCount', 'EmployeeCount'),
    ...branch,
  };
}

export function normalizeDepartmentDetail(raw: unknown): DepartmentDetailDto {
  return normalizeDepartmentListItem(raw);
}

export function normalizeDepartmentLookupItem(raw: unknown): DepartmentLookupItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
  };
}

export function normalizeDepartmentLookupList(raw: unknown): DepartmentLookupItemDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeDepartmentLookupItem(row));
}

export function normalizePagedDepartmentResult(raw: unknown): PagedResult<DepartmentListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeDepartmentListItem(row));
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
    ? rawItems.map((row) => normalizeDepartmentListItem(row))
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

export function extractCreatedDepartmentPublicId(raw: unknown): string {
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
