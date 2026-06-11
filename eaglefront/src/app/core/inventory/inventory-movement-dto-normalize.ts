import { pickField, tryParseApiEnum } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import {
  INVENTORY_MOVEMENT_TYPE_BY_NAME,
  INVENTORY_REFERENCE_ENTITY_TYPE_BY_NAME,
} from './inventory-movement-enum-maps';
import {
  InventoryMovementType,
  type InventoryMovementListItemDto,
} from './inventory-movement.model';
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

function movementType(o: Record<string, unknown>): InventoryMovementType {
  const raw = pickField(o, 'movementType', 'MovementType');
  const parsed = tryParseApiEnum(raw, INVENTORY_MOVEMENT_TYPE_BY_NAME);
  if (parsed !== null) {
    return parsed;
  }

  const numeric = typeof raw === 'number' ? raw : Number(raw);
  if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 16) {
    return numeric as InventoryMovementType;
  }

  return InventoryMovementType.AdjustmentIncrease;
}

function referenceEntityType(o: Record<string, unknown>): number {
  const raw = pickField(o, 'referenceEntityType', 'ReferenceEntityType');
  const parsed = tryParseApiEnum(raw, INVENTORY_REFERENCE_ENTITY_TYPE_BY_NAME);
  if (parsed !== null) {
    return parsed;
  }

  return num(o, 'referenceEntityType', 'ReferenceEntityType', 0);
}

export function normalizeInventoryMovementListItem(raw: unknown): InventoryMovementListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const warehousePublicId = str(o, 'warehousePublicId', 'WarehousePublicId');
  const productPublicId = str(o, 'productPublicId', 'ProductPublicId');
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  const batchPid = strNull(o, 'batchPublicId', 'BatchPublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    movementDate: str(o, 'movementDate', 'MovementDate'),
    movementType: movementType(o),
    referenceEntityType: referenceEntityType(o),
    referenceEntityId: num(o, 'referenceEntityId', 'ReferenceEntityId', 0),
    warehousePublicId: normalizeGuidString(warehousePublicId) || warehousePublicId,
    warehouseCode: str(o, 'warehouseCode', 'WarehouseCode'),
    productPublicId: normalizeGuidString(productPublicId) || productPublicId,
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    productVariantPublicId: variantPid ? normalizeGuidString(variantPid) || variantPid : null,
    productVariantCode: strNull(o, 'productVariantCode', 'ProductVariantCode'),
    batchPublicId: batchPid ? normalizeGuidString(batchPid) || batchPid : null,
    batchNo: strNull(o, 'batchNo', 'BatchNo'),
    qty: num(o, 'qty', 'Qty', 0),
    baseQty: num(o, 'baseQty', 'BaseQty', 0),
    unitCost: num(o, 'unitCost', 'UnitCost', 0),
    referenceDocumentNo: strNull(o, 'referenceDocumentNo', 'ReferenceDocumentNo'),
    referencePublicId: (() => {
      const refPid = strNull(o, 'referencePublicId', 'ReferencePublicId');
      return refPid ? normalizeGuidString(refPid) || refPid : null;
    })(),
  };
}

export function normalizePagedInventoryMovementResult(
  raw: unknown,
): PagedResult<InventoryMovementListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeInventoryMovementListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeInventoryMovementListItem(row)) : [];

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
