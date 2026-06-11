import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  StockRequestDetailDto,
  StockRequestLineDto,
  StockRequestListItemDto,
  StockRequestsSummaryDto,
  StockRequestStatusValue,
} from './stock-request.model';
import { StockRequestStatus } from './stock-request.model';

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

const STOCK_REQUEST_STATUS_BY_NAME: Record<string, StockRequestStatusValue> = {
  Draft: StockRequestStatus.Draft,
  Submitted: StockRequestStatus.Submitted,
  UnderReview: StockRequestStatus.UnderReview,
  Approved: StockRequestStatus.Approved,
  Rejected: StockRequestStatus.Rejected,
  PartiallyApproved: StockRequestStatus.PartiallyApproved,
  TransferCreated: StockRequestStatus.TransferCreated,
  Completed: StockRequestStatus.Completed,
  Cancelled: StockRequestStatus.Cancelled,
};

function status(o: Record<string, unknown>): StockRequestStatusValue {
  return parseApiEnum(pickField(o, 'status', 'Status'), STOCK_REQUEST_STATUS_BY_NAME, StockRequestStatus.Draft);
}

function normalizeLine(raw: unknown): StockRequestLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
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
    requestedQty: num(o, 'requestedQty', 'RequestedQty', 0),
    approvedQty: num(o, 'approvedQty', 'ApprovedQty', 0),
    notes: strNull(o, 'notes', 'Notes'),
    serialNo: strNull(o, 'serialNo', 'SerialNo'),
  };
}

export function normalizeStockRequestListItem(raw: unknown): StockRequestListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    requestingWarehousePublicId:
      normalizeGuidString(str(o, 'requestingWarehousePublicId', 'RequestingWarehousePublicId')) ||
      str(o, 'requestingWarehousePublicId', 'RequestingWarehousePublicId'),
    requestingWarehouseCode: str(o, 'requestingWarehouseCode', 'RequestingWarehouseCode'),
    requestingWarehouseNameAr: str(o, 'requestingWarehouseNameAr', 'RequestingWarehouseNameAr'),
    requestingWarehouseNameEn: str(o, 'requestingWarehouseNameEn', 'RequestingWarehouseNameEn'),
    supplyingWarehousePublicId:
      normalizeGuidString(str(o, 'supplyingWarehousePublicId', 'SupplyingWarehousePublicId')) ||
      str(o, 'supplyingWarehousePublicId', 'SupplyingWarehousePublicId'),
    supplyingWarehouseCode: str(o, 'supplyingWarehouseCode', 'SupplyingWarehouseCode'),
    supplyingWarehouseNameAr: str(o, 'supplyingWarehouseNameAr', 'SupplyingWarehouseNameAr'),
    supplyingWarehouseNameEn: str(o, 'supplyingWarehouseNameEn', 'SupplyingWarehouseNameEn'),
    status: status(o),
    requestedAt: str(o, 'requestedAt', 'RequestedAt'),
    submittedAt: strNull(o, 'submittedAt', 'SubmittedAt'),
    requestedByName: str(o, 'requestedByName', 'RequestedByName'),
    lineCount: num(o, 'lineCount', 'LineCount', 0),
    totalRequestedQty: num(o, 'totalRequestedQty', 'TotalRequestedQty', 0),
  };
}

export function normalizePagedStockRequestResult(raw: unknown): PagedResult<StockRequestListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = (o['items'] ?? o['Items']) as unknown;
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeStockRequestListItem) : [];
  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize: num(o, 'pageSize', 'PageSize', 10),
    totalCount: num(o, 'totalCount', 'TotalCount', 0),
    totalPages: num(o, 'totalPages', 'TotalPages', 0),
  };
}

export function normalizeStockRequestsSummary(raw: unknown): StockRequestsSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalRequests: num(o, 'totalRequests', 'TotalRequests', 0),
    pendingDrafts: num(o, 'pendingDrafts', 'PendingDrafts', 0),
    pendingReview: num(o, 'pendingReview', 'PendingReview', 0),
    approvedCount: num(o, 'approvedCount', 'ApprovedCount', 0),
  };
}

export function normalizeStockRequestDetail(raw: unknown): StockRequestDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines']) as unknown;
  const lines = Array.isArray(linesRaw) ? linesRaw.map(normalizeLine) : [];
  const transferPid = strNull(o, 'inventoryTransferPublicId', 'InventoryTransferPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    requestingWarehousePublicId:
      normalizeGuidString(str(o, 'requestingWarehousePublicId', 'RequestingWarehousePublicId')) ||
      str(o, 'requestingWarehousePublicId', 'RequestingWarehousePublicId'),
    requestingWarehouseCode: str(o, 'requestingWarehouseCode', 'RequestingWarehouseCode'),
    requestingWarehouseNameAr: str(o, 'requestingWarehouseNameAr', 'RequestingWarehouseNameAr'),
    requestingWarehouseNameEn: str(o, 'requestingWarehouseNameEn', 'RequestingWarehouseNameEn'),
    supplyingWarehousePublicId:
      normalizeGuidString(str(o, 'supplyingWarehousePublicId', 'SupplyingWarehousePublicId')) ||
      str(o, 'supplyingWarehousePublicId', 'SupplyingWarehousePublicId'),
    supplyingWarehouseCode: str(o, 'supplyingWarehouseCode', 'SupplyingWarehouseCode'),
    supplyingWarehouseNameAr: str(o, 'supplyingWarehouseNameAr', 'SupplyingWarehouseNameAr'),
    supplyingWarehouseNameEn: str(o, 'supplyingWarehouseNameEn', 'SupplyingWarehouseNameEn'),
    status: status(o),
    requestedAt: str(o, 'requestedAt', 'RequestedAt'),
    submittedAt: strNull(o, 'submittedAt', 'SubmittedAt'),
    reviewedAt: strNull(o, 'reviewedAt', 'ReviewedAt'),
    reviewNotes: strNull(o, 'reviewNotes', 'ReviewNotes'),
    requestedByName: str(o, 'requestedByName', 'RequestedByName'),
    reviewedByName: strNull(o, 'reviewedByName', 'ReviewedByName'),
    inventoryTransferPublicId: transferPid ? normalizeGuidString(transferPid) || transferPid : null,
    lines,
  };
}
