import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  ReorderingActionType,
  ReorderingTriggerMode,
  type ReorderingActionTypeValue,
  type ReorderingRuleDetailDto,
  type ReorderingRuleListItemDto,
  type ReorderingTriggerModeValue,
} from './reordering-rule.model';
import { extractCreatedPublicId } from './work-center-dto-normalize';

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

function enumValue<T extends number>(raw: number, allowed: readonly T[], fallback: T): T {
  return allowed.includes(raw as T) ? (raw as T) : fallback;
}

export function normalizeReorderingRuleListItem(raw: unknown): ReorderingRuleListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const productPublicId = str(o, 'productPublicId', 'ProductPublicId');
  const warehousePublicId = str(o, 'warehousePublicId', 'WarehousePublicId');
  const triggerRaw = num(o, 'triggerMode', 'TriggerMode', ReorderingTriggerMode.Manual);
  const actionRaw = num(o, 'actionType', 'ActionType', ReorderingActionType.CreateProductionOrder);

  return {
    publicId: normalizeGuidString(publicId) || publicId,
    productPublicId: normalizeGuidString(productPublicId) || productPublicId,
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    warehousePublicId: normalizeGuidString(warehousePublicId) || warehousePublicId,
    warehouseCode: str(o, 'warehouseCode', 'WarehouseCode'),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    minQty: num(o, 'minQty', 'MinQty', 0),
    maxQty: num(o, 'maxQty', 'MaxQty', 0),
    triggerMode: enumValue<ReorderingTriggerModeValue>(
      triggerRaw,
      [ReorderingTriggerMode.Manual, ReorderingTriggerMode.Automatic],
      ReorderingTriggerMode.Manual,
    ),
    actionType: enumValue<ReorderingActionTypeValue>(
      actionRaw,
      [ReorderingActionType.CreateProductionOrder, ReorderingActionType.CreatePurchaseRequest],
      ReorderingActionType.CreateProductionOrder,
    ),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeReorderingRuleDetail(raw: unknown): ReorderingRuleDetailDto {
  const base = normalizeReorderingRuleListItem(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    ...base,
    createdAt: optionalStr(o, 'createdAt', 'CreatedAt'),
    updatedAt: optionalStr(o, 'updatedAt', 'UpdatedAt'),
  };
}

export function normalizePagedReorderingRuleResult(raw: unknown): PagedResult<ReorderingRuleListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeReorderingRuleListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeReorderingRuleListItem(row)) : [];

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

export { extractCreatedPublicId };
