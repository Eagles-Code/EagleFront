import type { PagedResult } from '../models/api-response.model';
import type {
  WorkCenterDetailDto,
  WorkCenterImportResultDto,
  WorkCenterImportRowErrorDto,
  WorkCenterListItemDto,
} from './work-center.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function optionalStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return null;
  }
  const s = String(v).trim();
  return s ? s : null;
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

export function normalizeWorkCenterListItem(raw: unknown): WorkCenterListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const branchPublicId = str(o, 'branchPublicId', 'BranchPublicId');
  const linkedAssetPublicId = optionalStr(o, 'linkedMaintenanceAssetPublicId', 'LinkedMaintenanceAssetPublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    branchPublicId: normalizeGuidString(branchPublicId) || branchPublicId,
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    hourlyLaborRate: num(o, 'hourlyLaborRate', 'HourlyLaborRate', 0),
    hourlyOverheadRate: num(o, 'hourlyOverheadRate', 'HourlyOverheadRate', 0),
    capacityHoursPerDay: num(o, 'capacityHoursPerDay', 'CapacityHoursPerDay', 0),
    linkedMaintenanceAssetPublicId: linkedAssetPublicId
      ? normalizeGuidString(linkedAssetPublicId) || linkedAssetPublicId
      : null,
    linkedMaintenanceAssetCode: optionalStr(o, 'linkedMaintenanceAssetCode', 'LinkedMaintenanceAssetCode'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeWorkCenterDetail(raw: unknown): WorkCenterDetailDto {
  const base = normalizeWorkCenterListItem(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    ...base,
    createdAt: optionalStr(o, 'createdAt', 'CreatedAt'),
    updatedAt: optionalStr(o, 'updatedAt', 'UpdatedAt'),
  };
}

export function normalizePagedWorkCenterResult(raw: unknown): PagedResult<WorkCenterListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeWorkCenterListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeWorkCenterListItem(row)) : [];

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

export function normalizeWorkCenterImportRowError(raw: unknown): WorkCenterImportRowErrorDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    rowNumber: num(o, 'rowNumber', 'RowNumber', 0),
    message: str(o, 'message', 'Message'),
    code: optionalStr(o, 'code', 'Code'),
  };
}

export function normalizeWorkCenterImportResult(raw: unknown): WorkCenterImportResultDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawErrors = o['errors'] ?? o['Errors'];
  const errors = Array.isArray(rawErrors)
    ? rawErrors.map((row) => normalizeWorkCenterImportRowError(row))
    : [];
  return {
    totalRows: num(o, 'totalRows', 'TotalRows', 0),
    successCount: num(o, 'successCount', 'SuccessCount', 0),
    failureCount: num(o, 'failureCount', 'FailureCount', 0),
    errors,
  };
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
