import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  InventoryTransferProductLineListItemDto,
} from './inventory-transfer-product-line.model';
import type { InventoryTransferFulfillmentStatusValue } from './inventory-transfer.model';
import { InventoryTransferFulfillmentStatus } from './inventory-transfer.model';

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

const FULFILLMENT_STATUS_BY_NAME: Record<string, InventoryTransferFulfillmentStatusValue> = {
  Draft: InventoryTransferFulfillmentStatus.Draft,
  InTransit: InventoryTransferFulfillmentStatus.InTransit,
  PartiallyReceived: InventoryTransferFulfillmentStatus.PartiallyReceived,
  Received: InventoryTransferFulfillmentStatus.Received,
  Cancelled: InventoryTransferFulfillmentStatus.Cancelled,
  draft: InventoryTransferFulfillmentStatus.Draft,
  inTransit: InventoryTransferFulfillmentStatus.InTransit,
  partiallyReceived: InventoryTransferFulfillmentStatus.PartiallyReceived,
  received: InventoryTransferFulfillmentStatus.Received,
  cancelled: InventoryTransferFulfillmentStatus.Cancelled,
};

function fulfillmentStatus(o: Record<string, unknown>): InventoryTransferFulfillmentStatusValue {
  return parseApiEnum(
    pickField(o, 'fulfillmentStatus', 'FulfillmentStatus'),
    FULFILLMENT_STATUS_BY_NAME,
    InventoryTransferFulfillmentStatus.Draft,
  );
}

export function normalizeInventoryTransferProductLineListItem(
  raw: unknown,
): InventoryTransferProductLineListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  return {
    transferPublicId:
      normalizeGuidString(str(o, 'transferPublicId', 'TransferPublicId')) ||
      str(o, 'transferPublicId', 'TransferPublicId'),
    transferCode: str(o, 'transferCode', 'TransferCode'),
    fromWarehousePublicId:
      normalizeGuidString(str(o, 'fromWarehousePublicId', 'FromWarehousePublicId')) ||
      str(o, 'fromWarehousePublicId', 'FromWarehousePublicId'),
    fromWarehouseNameAr: str(o, 'fromWarehouseNameAr', 'FromWarehouseNameAr'),
    fromWarehouseNameEn: str(o, 'fromWarehouseNameEn', 'FromWarehouseNameEn'),
    toWarehousePublicId:
      normalizeGuidString(str(o, 'toWarehousePublicId', 'ToWarehousePublicId')) ||
      str(o, 'toWarehousePublicId', 'ToWarehousePublicId'),
    toWarehouseNameAr: str(o, 'toWarehouseNameAr', 'ToWarehouseNameAr'),
    toWarehouseNameEn: str(o, 'toWarehouseNameEn', 'ToWarehouseNameEn'),
    transferDate: str(o, 'transferDate', 'TransferDate'),
    fulfillmentStatus: fulfillmentStatus(o),
    productPublicId:
      normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')) ||
      str(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    productVariantPublicId: variantPid ? normalizeGuidString(variantPid) || variantPid : null,
    unitPublicId:
      normalizeGuidString(str(o, 'unitPublicId', 'UnitPublicId')) || str(o, 'unitPublicId', 'UnitPublicId'),
    unitNameAr: str(o, 'unitNameAr', 'UnitNameAr'),
    unitNameEn: str(o, 'unitNameEn', 'UnitNameEn'),
    expectedQty: num(o, 'expectedQty', 'ExpectedQty', 0),
    receivedQty: num(o, 'receivedQty', 'ReceivedQty', 0),
    remainingQty: num(o, 'remainingQty', 'RemainingQty', 0),
  };
}

export function normalizePagedInventoryTransferProductLineResult(
  raw: unknown,
): PagedResult<InventoryTransferProductLineListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeInventoryTransferProductLineListItem(row));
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
    ? rawItems.map((row) => normalizeInventoryTransferProductLineListItem(row))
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
