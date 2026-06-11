import { parseApiEnum, pickField, tryParseApiEnum } from '../api/parse-api-enum';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  DiscrepancyCommentDto,
  DiscrepancyDetailDto,
  DiscrepancyLineDto,
  DiscrepancyListItemDto,
  DiscrepancyResolutionTypeValue,
  InventoryDiscrepancyStatusValue,
} from './inventory-discrepancy.model';
import { DiscrepancyResolutionType, InventoryDiscrepancyStatus } from './inventory-discrepancy.model';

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

function guid(o: Record<string, unknown>, camel: string, pascal: string): string {
  const raw = str(o, camel, pascal);
  return normalizeGuidString(raw) || raw;
}

const DISCREPANCY_STATUS_BY_NAME: Record<string, InventoryDiscrepancyStatusValue> = {
  Open: InventoryDiscrepancyStatus.Open,
  UnderInvestigation: InventoryDiscrepancyStatus.UnderInvestigation,
  Resolved: InventoryDiscrepancyStatus.Resolved,
  Closed: InventoryDiscrepancyStatus.Closed,
};

const RESOLUTION_TYPE_BY_NAME: Record<string, DiscrepancyResolutionTypeValue> = {
  ResendMissingItems: DiscrepancyResolutionType.ResendMissingItems,
  CancelMissingItems: DiscrepancyResolutionType.CancelMissingItems,
  MoveToTransit: DiscrepancyResolutionType.MoveToTransit,
  AcceptReceivedOnly: DiscrepancyResolutionType.AcceptReceivedOnly,
  ReturnToSource: DiscrepancyResolutionType.ReturnToSource,
  InventoryAdjustment: DiscrepancyResolutionType.InventoryAdjustment,
};

function statusValue(o: Record<string, unknown>): InventoryDiscrepancyStatusValue {
  return parseApiEnum(
    pickField(o, 'status', 'Status'),
    DISCREPANCY_STATUS_BY_NAME,
    InventoryDiscrepancyStatus.Open,
  );
}

function resolutionValue(o: Record<string, unknown>): DiscrepancyResolutionTypeValue | null {
  const raw = pickField(o, 'resolutionType', 'ResolutionType');
  if (raw === null || raw === undefined || raw === '') {
    return null;
  }
  return tryParseApiEnum(raw, RESOLUTION_TYPE_BY_NAME);
}

function normalizeLine(raw: unknown): DiscrepancyLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    productPublicId: guid(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    sentQty: num(o, 'sentQty', 'SentQty', 0),
    receivedQty: num(o, 'receivedQty', 'ReceivedQty', 0),
    differenceQty: num(o, 'differenceQty', 'DifferenceQty', 0),
  };
}

function normalizeComment(raw: unknown): DiscrepancyCommentDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    comment: str(o, 'comment', 'Comment'),
    createdByName: str(o, 'createdByName', 'CreatedByName'),
    createdAt: str(o, 'createdAt', 'CreatedAt'),
  };
}

export function normalizeDiscrepancyListItem(raw: unknown): DiscrepancyListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    status: statusValue(o),
    resolutionType: resolutionValue(o),
    detectedAt: str(o, 'detectedAt', 'DetectedAt'),
    transferPublicId: guid(o, 'transferPublicId', 'TransferPublicId'),
    transferCode: str(o, 'transferCode', 'TransferCode'),
  };
}

export function normalizeDiscrepancyDetail(raw: unknown): DiscrepancyDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines']) as unknown;
  const commentsRaw = (o['comments'] ?? o['Comments']) as unknown;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    status: statusValue(o),
    resolutionType: resolutionValue(o),
    resolutionNotes: strNull(o, 'resolutionNotes', 'ResolutionNotes'),
    detectedAt: str(o, 'detectedAt', 'DetectedAt'),
    resolvedAt: strNull(o, 'resolvedAt', 'ResolvedAt'),
    transferPublicId: guid(o, 'transferPublicId', 'TransferPublicId'),
    transferCode: str(o, 'transferCode', 'TransferCode'),
    fromWarehousePublicId: guid(o, 'fromWarehousePublicId', 'FromWarehousePublicId'),
    fromWarehouseCode: str(o, 'fromWarehouseCode', 'FromWarehouseCode'),
    fromWarehouseNameAr: str(o, 'fromWarehouseNameAr', 'FromWarehouseNameAr'),
    fromWarehouseNameEn: str(o, 'fromWarehouseNameEn', 'FromWarehouseNameEn'),
    toWarehousePublicId: guid(o, 'toWarehousePublicId', 'ToWarehousePublicId'),
    toWarehouseCode: str(o, 'toWarehouseCode', 'ToWarehouseCode'),
    toWarehouseNameAr: str(o, 'toWarehouseNameAr', 'ToWarehouseNameAr'),
    toWarehouseNameEn: str(o, 'toWarehouseNameEn', 'ToWarehouseNameEn'),
    lines: Array.isArray(linesRaw) ? linesRaw.map(normalizeLine) : [],
    comments: Array.isArray(commentsRaw) ? commentsRaw.map(normalizeComment) : [],
  };
}
