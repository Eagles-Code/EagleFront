import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import { readTransferLineSerialNo } from './inventory-transfer-line-serial.util';
import type {
  InventoryTransferDetailDto,
  InventoryTransferFulfillmentStatusValue,
  InventoryTransferLineDto,
  InventoryTransferListItemDto,
  InventoryTransfersSummaryDto,
} from './inventory-transfer.model';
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

function bool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return defaultValue;
  }
  if (typeof v === 'boolean') {
    return v;
  }
  return String(v).toLowerCase() === 'true';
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

function normalizeLine(raw: unknown): InventoryTransferLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  const batchPid = strNull(o, 'batchPublicId', 'BatchPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    productPublicId:
      normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')) ||
      str(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    productVariantPublicId: variantPid ? normalizeGuidString(variantPid) || variantPid : null,
    productVariantCode: strNull(o, 'productVariantCode', 'ProductVariantCode'),
    unitPublicId:
      normalizeGuidString(str(o, 'unitPublicId', 'UnitPublicId')) || str(o, 'unitPublicId', 'UnitPublicId'),
    unitNameAr: str(o, 'unitNameAr', 'UnitNameAr'),
    unitNameEn: str(o, 'unitNameEn', 'UnitNameEn'),
    batchPublicId: batchPid ? normalizeGuidString(batchPid) || batchPid : null,
    batchNo: strNull(o, 'batchNo', 'BatchNo'),
    serialNo: readTransferLineSerialNo(o),
    expectedQty: num(o, 'expectedQty', 'ExpectedQty', 0),
    receivedQty: num(o, 'receivedQty', 'ReceivedQty', 0),
    remainingQty: num(o, 'remainingQty', 'RemainingQty', 0),
    lineNote: strNull(o, 'lineNote', 'LineNote'),
  };
}

export function normalizeInventoryTransferListItem(raw: unknown): InventoryTransferListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    fromWarehousePublicId:
      normalizeGuidString(str(o, 'fromWarehousePublicId', 'FromWarehousePublicId')) ||
      str(o, 'fromWarehousePublicId', 'FromWarehousePublicId'),
    fromWarehouseCode: str(o, 'fromWarehouseCode', 'FromWarehouseCode'),
    fromWarehouseNameAr: str(o, 'fromWarehouseNameAr', 'FromWarehouseNameAr'),
    fromWarehouseNameEn: str(o, 'fromWarehouseNameEn', 'FromWarehouseNameEn'),
    toWarehousePublicId:
      normalizeGuidString(str(o, 'toWarehousePublicId', 'ToWarehousePublicId')) ||
      str(o, 'toWarehousePublicId', 'ToWarehousePublicId'),
    toWarehouseCode: str(o, 'toWarehouseCode', 'ToWarehouseCode'),
    toWarehouseNameAr: str(o, 'toWarehouseNameAr', 'ToWarehouseNameAr'),
    toWarehouseNameEn: str(o, 'toWarehouseNameEn', 'ToWarehouseNameEn'),
    transferDate: str(o, 'transferDate', 'TransferDate'),
    fulfillmentStatus: fulfillmentStatus(o),
    lineCount: num(o, 'lineCount', 'LineCount', 0),
    totalQty: num(o, 'totalQty', 'TotalQty', 0),
    canCurrentUserReceive: bool(o, 'canCurrentUserReceive', 'CanCurrentUserReceive'),
  };
}

export function normalizeInventoryTransferDetail(raw: unknown): InventoryTransferDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawLines = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(rawLines) ? rawLines.map((row) => normalizeLine(row)) : [];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    fromWarehousePublicId:
      normalizeGuidString(str(o, 'fromWarehousePublicId', 'FromWarehousePublicId')) ||
      str(o, 'fromWarehousePublicId', 'FromWarehousePublicId'),
    fromWarehouseCode: str(o, 'fromWarehouseCode', 'FromWarehouseCode'),
    fromWarehouseNameAr: str(o, 'fromWarehouseNameAr', 'FromWarehouseNameAr'),
    fromWarehouseNameEn: str(o, 'fromWarehouseNameEn', 'FromWarehouseNameEn'),
    toWarehousePublicId:
      normalizeGuidString(str(o, 'toWarehousePublicId', 'ToWarehousePublicId')) ||
      str(o, 'toWarehousePublicId', 'ToWarehousePublicId'),
    toWarehouseCode: str(o, 'toWarehouseCode', 'ToWarehouseCode'),
    toWarehouseNameAr: str(o, 'toWarehouseNameAr', 'ToWarehouseNameAr'),
    toWarehouseNameEn: str(o, 'toWarehouseNameEn', 'ToWarehouseNameEn'),
    transferDate: str(o, 'transferDate', 'TransferDate'),
    fulfillmentStatus: fulfillmentStatus(o),
    transportResponsible: strNull(o, 'transportResponsible', 'TransportResponsible'),
    notes: strNull(o, 'notes', 'Notes'),
    receiptNotes: strNull(o, 'receiptNotes', 'ReceiptNotes'),
    expectedArrivalUtc: strNull(o, 'expectedArrivalUtc', 'ExpectedArrivalUtc'),
    shippingCostEstimate: num(o, 'shippingCostEstimate', 'ShippingCostEstimate', 0) || null,
    hasTransportInsurance: bool(o, 'hasTransportInsurance', 'HasTransportInsurance'),
    postedAt: strNull(o, 'postedAt', 'PostedAt'),
    receivedAtUtc: strNull(o, 'receivedAtUtc', 'ReceivedAtUtc'),
    postedByName: strNull(o, 'postedByName', 'PostedByName'),
    receivedByName: strNull(o, 'receivedByName', 'ReceivedByName'),
    canCurrentUserReceive: bool(o, 'canCurrentUserReceive', 'CanCurrentUserReceive'),
    stockRequestPublicId: (() => {
      const pid = strNull(o, 'stockRequestPublicId', 'StockRequestPublicId');
      return pid ? normalizeGuidString(pid) || pid : null;
    })(),
    stockRequestCode: strNull(o, 'stockRequestCode', 'StockRequestCode'),
    lines,
  };
}

export function normalizeInventoryTransfersSummary(raw: unknown): InventoryTransfersSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const whPid = strNull(o, 'mostActiveWarehousePublicId', 'MostActiveWarehousePublicId');
  return {
    totalTransfers: num(o, 'totalTransfers', 'TotalTransfers', 0),
    pendingDrafts: num(o, 'pendingDrafts', 'PendingDrafts', 0),
    mostActiveWarehousePublicId: whPid ? normalizeGuidString(whPid) || whPid : null,
    mostActiveWarehouseNameAr: strNull(o, 'mostActiveWarehouseNameAr', 'MostActiveWarehouseNameAr'),
    mostActiveWarehouseNameEn: strNull(o, 'mostActiveWarehouseNameEn', 'MostActiveWarehouseNameEn'),
    incomingQty: num(o, 'incomingQty', 'IncomingQty', 0),
    outgoingQty: num(o, 'outgoingQty', 'OutgoingQty', 0),
  };
}

export function normalizePagedInventoryTransferResult(
  raw: unknown,
): PagedResult<InventoryTransferListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeInventoryTransferListItem(row));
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
    ? rawItems.map((row) => normalizeInventoryTransferListItem(row))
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
