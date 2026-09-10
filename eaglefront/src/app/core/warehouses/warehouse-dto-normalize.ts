import type { PagedResult } from '../models/api-response.model';
import type {
  WarehouseCreateResult,
  WarehouseDetailDto,
  WarehouseLinkAllProductsResult,
  WarehouseListItemDto,
  WarehouseLookupItem,
} from '../models/warehouse.model';
import { WarehouseCostingMethod, WarehouseUsageType, type WarehouseCostingMethodValue, type WarehouseUsageTypeValue } from '../models/warehouse.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return defaultValue;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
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

function costingMethod(o: Record<string, unknown>): WarehouseCostingMethodValue {
  const v = o['costingMethod'] ?? o['CostingMethod'];
  if (v === null || v === undefined) {
    return WarehouseCostingMethod.WeightedAverage;
  }
  const n = typeof v === 'number' ? v : Number(v);
  if (n === WarehouseCostingMethod.Fifo) {
    return WarehouseCostingMethod.Fifo;
  }
  return WarehouseCostingMethod.WeightedAverage;
}

function usageType(o: Record<string, unknown>): WarehouseUsageTypeValue {
  const v = o['usageType'] ?? o['UsageType'];
  if (v === null || v === undefined) {
    return WarehouseUsageType.General;
  }
  const n = typeof v === 'number' ? v : Number(v);
  if (n === WarehouseUsageType.Maintenance) {
    return WarehouseUsageType.Maintenance;
  }
  if (n === WarehouseUsageType.Parts) {
    return WarehouseUsageType.Parts;
  }
  return WarehouseUsageType.General;
}

export function normalizeWarehouseListItem(raw: unknown): WarehouseListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const branchPid =
    normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) || str(o, 'branchPublicId', 'BranchPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    branchPublicId: branchPid || '',
    branchCode: str(o, 'branchCode', 'BranchCode'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    isDefault: bool(o, 'isDefault', 'IsDefault', false),
    costingMethod: costingMethod(o),
    usageType: usageType(o),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeWarehouseDetail(raw: unknown): WarehouseDetailDto {
  return normalizeWarehouseListItem(raw);
}

export function normalizeWarehouseLookupItem(raw: unknown): WarehouseLookupItem {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const branchPid =
    normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) || str(o, 'branchPublicId', 'BranchPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    branchPublicId: branchPid || '',
    usageType: usageType(o),
  };
}

/** Normalizes API `PagedResult` (camelCase or PascalCase) or a bare array. */
export function normalizePagedWarehouseResult(raw: unknown): PagedResult<WarehouseListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeWarehouseListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeWarehouseListItem(row)) : [];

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

/** @deprecated Use {@link normalizePagedWarehouseResult}. */
export function normalizePagedWarehouseItems<T extends { items?: unknown }>(data: T): T {
  return normalizePagedWarehouseResult(data) as unknown as T;
}

/** Maps lookup rows to list rows for branch-filtered views (missing fields use safe defaults). */
export function lookupItemToListItem(item: WarehouseLookupItem): WarehouseListItemDto {
  return {
    publicId: item.publicId,
    code: item.code,
    branchPublicId: item.branchPublicId,
    branchCode: '',
    nameAr: item.nameAr,
    nameEn: item.nameEn,
    isDefault: false,
    costingMethod: WarehouseCostingMethod.WeightedAverage,
    usageType: item.usageType ?? WarehouseUsageType.General,
    isActive: true,
  };
}

export function normalizeWarehouseLookupList(raw: unknown): WarehouseLookupItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeWarehouseLookupItem(row));
}

export function normalizeWarehouseCreateResult(raw: unknown): WarehouseCreateResult {
  const publicId = extractCreatedPublicId(raw);
  if (!raw || typeof raw !== 'object') {
    return { publicId, linksCreated: 0, totalProducts: 0 };
  }
  const o = raw as Record<string, unknown>;
  return {
    publicId,
    linksCreated: num(o, 'linksCreated', 'LinksCreated'),
    totalProducts: num(o, 'totalProducts', 'TotalProducts'),
  };
}

export function normalizeWarehouseLinkAllProductsResult(raw: unknown): WarehouseLinkAllProductsResult {
  if (!raw || typeof raw !== 'object') {
    return { linksCreated: 0, totalProducts: 0 };
  }
  const o = raw as Record<string, unknown>;
  return {
    linksCreated: num(o, 'linksCreated', 'LinksCreated'),
    totalProducts: num(o, 'totalProducts', 'TotalProducts'),
  };
}

/** `POST /api/warehouses` may return `data` as Guid string or wrapped object. */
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
