import type { PagedResult } from '../models/api-response.model';
import type { InventoryBalanceListItemDto } from './inventory-balance.model';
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
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return defaultValue;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

export function normalizeInventoryBalanceListItem(raw: unknown): InventoryBalanceListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const warehousePublicId = str(o, 'warehousePublicId', 'WarehousePublicId');
  const productPublicId = str(o, 'productPublicId', 'ProductPublicId');
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    warehousePublicId: normalizeGuidString(warehousePublicId) || warehousePublicId,
    warehouseCode: str(o, 'warehouseCode', 'WarehouseCode'),
    productPublicId: normalizeGuidString(productPublicId) || productPublicId,
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    productVariantPublicId: variantPid ? normalizeGuidString(variantPid) || variantPid : null,
    productVariantCode: strNull(o, 'productVariantCode', 'ProductVariantCode'),
    onHandQty: num(o, 'onHandQty', 'OnHandQty', 0),
    reservedQty: num(o, 'reservedQty', 'ReservedQty', 0),
    averageCost: num(o, 'averageCost', 'AverageCost', 0),
    lastCost: num(o, 'lastCost', 'LastCost', 0),
    lastMovementAt: strNull(o, 'lastMovementAt', 'LastMovementAt'),
  };
}

export function normalizePagedInventoryBalanceResult(
  raw: unknown,
): PagedResult<InventoryBalanceListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeInventoryBalanceListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeInventoryBalanceListItem(row)) : [];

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
