import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  InventoryCountDocumentStatusValue,
  InventoryCountSessionDetailDto,
  InventoryCountSessionLineDto,
  InventoryCountSessionListItemDto,
  InventoryCountSessionsSummaryDto,
} from './inventory-count-session.model';
import { InventoryCountDocumentStatus } from './inventory-count-session.model';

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

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

const COUNT_DOCUMENT_STATUS_BY_NAME: Record<string, InventoryCountDocumentStatusValue> = {
  Draft: InventoryCountDocumentStatus.Draft,
  Posted: InventoryCountDocumentStatus.Posted,
};

function documentStatus(o: Record<string, unknown>): InventoryCountDocumentStatusValue {
  const parsed = parseApiEnum(
    pickField(o, 'status', 'Status'),
    COUNT_DOCUMENT_STATUS_BY_NAME,
    InventoryCountDocumentStatus.Draft,
  );
  return parsed === InventoryCountDocumentStatus.Posted
    ? InventoryCountDocumentStatus.Posted
    : InventoryCountDocumentStatus.Draft;
}

function normalizeLine(raw: unknown): InventoryCountSessionLineDto {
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
    systemQty: num(o, 'systemQty', 'SystemQty', 0),
    countedQty: numNull(o, 'countedQty', 'CountedQty'),
    differenceQty: num(o, 'differenceQty', 'DifferenceQty', 0),
  };
}

export function normalizeInventoryCountSessionListItem(raw: unknown): InventoryCountSessionListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    warehousePublicId:
      normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')) ||
      str(o, 'warehousePublicId', 'WarehousePublicId'),
    warehouseCode: str(o, 'warehouseCode', 'WarehouseCode'),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    countDate: str(o, 'countDate', 'CountDate'),
    status: documentStatus(o),
    lineCount: num(o, 'lineCount', 'LineCount', 0),
    enteredLineCount: num(o, 'enteredLineCount', 'EnteredLineCount', 0),
    progressPercent: num(o, 'progressPercent', 'ProgressPercent', 0),
  };
}

export function normalizePagedInventoryCountSessionResult(raw: unknown): PagedResult<InventoryCountSessionListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw)
    ? itemsRaw.map((x) => normalizeInventoryCountSessionListItem(x))
    : [];
  const pageNumber = num(o, 'pageNumber', 'PageNumber', 1);
  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }
  return {
    items,
    pageNumber,
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizeInventoryCountSessionsSummary(raw: unknown): InventoryCountSessionsSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const whPid = strNull(o, 'lastPostedWarehousePublicId', 'LastPostedWarehousePublicId');
  return {
    openSessions: num(o, 'openSessions', 'OpenSessions', 0),
    sessionsStartedToday: num(o, 'sessionsStartedToday', 'SessionsStartedToday', 0),
    overallCompletionPercent: num(o, 'overallCompletionPercent', 'OverallCompletionPercent', 0),
    lastPostedWarehousePublicId: whPid ? normalizeGuidString(whPid) || whPid : null,
    lastPostedWarehouseNameAr: strNull(o, 'lastPostedWarehouseNameAr', 'LastPostedWarehouseNameAr'),
    lastPostedWarehouseNameEn: strNull(o, 'lastPostedWarehouseNameEn', 'LastPostedWarehouseNameEn'),
    lastPostedAt: strNull(o, 'lastPostedAt', 'LastPostedAt'),
  };
}

export function normalizeInventoryCountSessionDetail(raw: unknown): InventoryCountSessionDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(linesRaw) ? linesRaw.map((x) => normalizeLine(x)) : [];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    warehousePublicId:
      normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')) ||
      str(o, 'warehousePublicId', 'WarehousePublicId'),
    warehouseCode: str(o, 'warehouseCode', 'WarehouseCode'),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    countDate: str(o, 'countDate', 'CountDate'),
    status: documentStatus(o),
    approvedAt: strNull(o, 'approvedAt', 'ApprovedAt'),
    responsibleUserName: strNull(o, 'responsibleUserName', 'ResponsibleUserName'),
    lines,
  };
}
