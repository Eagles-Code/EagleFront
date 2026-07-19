import { parseApiEnum } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import {
  TeardownLineDestination,
  TeardownLineStatus,
  TeardownOrderReason,
  TeardownOrderStatus,
  TeardownPartCondition,
  TeardownReinstallSourceType,
  type ConfirmTeardownOrderResult,
  type SerialGenealogyTraceItemDto,
  type TeardownLineDestinationValue,
  type TeardownLineStatusValue,
  type TeardownOrderDetailDto,
  type TeardownOrderLineDto,
  type TeardownOrderListItemDto,
  type TeardownOrderReasonValue,
  type TeardownOrderStatusValue,
  type TeardownPartConditionValue,
  type TeardownReinstallSourceTypeValue,
} from './teardown-order.model';

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v == null ? fallback : String(v);
}

function nullableStr(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s || null;
}

const ORDER_STATUS_BY_NAME: Record<string, TeardownOrderStatusValue> = {
  Draft: TeardownOrderStatus.Draft,
  Confirmed: TeardownOrderStatus.Confirmed,
  PartiallyReinstalled: TeardownOrderStatus.PartiallyReinstalled,
  Closed: TeardownOrderStatus.Closed,
  Cancelled: TeardownOrderStatus.Cancelled,
};

const ORDER_REASON_BY_NAME: Record<string, TeardownOrderReasonValue> = {
  MaintenanceRepair: TeardownOrderReason.MaintenanceRepair,
  Refurbishment: TeardownOrderReason.Refurbishment,
  ComponentHarvesting: TeardownOrderReason.ComponentHarvesting,
};

const LINE_STATUS_BY_NAME: Record<string, TeardownLineStatusValue> = {
  Removed: TeardownLineStatus.Removed,
  Allocated: TeardownLineStatus.Allocated,
  PendingReturn: TeardownLineStatus.PendingReturn,
  Reinstalled: TeardownLineStatus.Reinstalled,
};

const LINE_DESTINATION_BY_NAME: Record<string, TeardownLineDestinationValue> = {
  ReturnToStock: TeardownLineDestination.ReturnToStock,
  AllocatedToProduction: TeardownLineDestination.AllocatedToProduction,
  AllocatedToMaintenance: TeardownLineDestination.AllocatedToMaintenance,
};

const REINSTALL_SOURCE_BY_NAME: Record<string, TeardownReinstallSourceTypeValue> = {
  SameSerialReturned: TeardownReinstallSourceType.SameSerialReturned,
  StockSubstitute: TeardownReinstallSourceType.StockSubstitute,
  NewPurchase: TeardownReinstallSourceType.NewPurchase,
};

const PART_CONDITION_BY_NAME: Record<string, TeardownPartConditionValue> = {
  Sound: TeardownPartCondition.Sound,
  SevereWear: TeardownPartCondition.SevereWear,
  TotalDamage: TeardownPartCondition.TotalDamage,
  Usable: TeardownPartCondition.Usable,
  NeedsMaintenance: TeardownPartCondition.NeedsMaintenance,
};

export function parseTeardownOrderStatus(v: unknown): TeardownOrderStatusValue {
  return parseApiEnum(v, ORDER_STATUS_BY_NAME, TeardownOrderStatus.Draft);
}

export function parseTeardownOrderReason(v: unknown): TeardownOrderReasonValue {
  return parseApiEnum(v, ORDER_REASON_BY_NAME, TeardownOrderReason.MaintenanceRepair);
}

function parseLineStatus(v: unknown): TeardownLineStatusValue {
  return parseApiEnum(v, LINE_STATUS_BY_NAME, TeardownLineStatus.Removed);
}

function parseLineDestination(v: unknown): TeardownLineDestinationValue | null {
  if (v == null) return null;
  return parseApiEnum(v, LINE_DESTINATION_BY_NAME, TeardownLineDestination.ReturnToStock);
}

function parseReinstallSource(v: unknown): TeardownReinstallSourceTypeValue | null {
  if (v == null) return null;
  return parseApiEnum(v, REINSTALL_SOURCE_BY_NAME, TeardownReinstallSourceType.SameSerialReturned);
}

export function normalizeTeardownOrderListItem(raw: unknown): TeardownOrderListItemDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    documentNo: str(r['documentNo'] ?? r['DocumentNo']),
    createdAt: str(r['createdAt'] ?? r['CreatedAt']),
    status: parseTeardownOrderStatus(r['status'] ?? r['Status']),
    reason: parseTeardownOrderReason(r['reason'] ?? r['Reason']),
    parentSerialNo: str(r['parentSerialNo'] ?? r['ParentSerialNo']),
    branchNameAr: str(r['branchNameAr'] ?? r['BranchNameAr']),
    branchNameEn: str(r['branchNameEn'] ?? r['BranchNameEn']),
    warehouseNameAr: str(r['warehouseNameAr'] ?? r['WarehouseNameAr']),
    warehouseNameEn: str(r['warehouseNameEn'] ?? r['WarehouseNameEn']),
    lineCount: num(r['lineCount'] ?? r['LineCount']),
    linkedMaintenanceWorkOrderPublicId: nullableStr(
      r['linkedMaintenanceWorkOrderPublicId'] ?? r['LinkedMaintenanceWorkOrderPublicId'],
    ),
  };
}

export function normalizePagedTeardownOrders(raw: unknown): PagedResult<TeardownOrderListItemDto> {
  const r = (raw ?? {}) as Record<string, unknown>;
  const itemsRaw = (r['items'] ?? r['Items'] ?? []) as unknown[];
  const pageSize = num(r['pageSize'] ?? r['PageSize'], 10);
  const totalCount = num(r['totalCount'] ?? r['TotalCount']);
  const totalPages =
    num(r['totalPages'] ?? r['TotalPages']) || (pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0);
  return {
    items: itemsRaw.map(normalizeTeardownOrderListItem),
    pageNumber: num(r['pageNumber'] ?? r['PageNumber'], 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

function parsePartCondition(v: unknown): TeardownPartConditionValue | null {
  if (v == null) return null;
  return parseApiEnum(v, PART_CONDITION_BY_NAME, TeardownPartCondition.Sound);
}

function normalizeLine(raw: unknown): TeardownOrderLineDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    componentProductPublicId: str(r['componentProductPublicId'] ?? r['ComponentProductPublicId']),
    productCode: str(r['productCode'] ?? r['ProductCode']),
    productNameAr: str(r['productNameAr'] ?? r['ProductNameAr']),
    productNameEn: str(r['productNameEn'] ?? r['ProductNameEn']),
    componentVariantPublicId: nullableStr(r['componentVariantPublicId'] ?? r['ComponentVariantPublicId']),
    removedSerialNumber: nullableStr(r['removedSerialNumber'] ?? r['RemovedSerialNumber']),
    removedBatchPublicId: nullableStr(r['removedBatchPublicId'] ?? r['RemovedBatchPublicId']),
    removalMovementPublicId: nullableStr(r['removalMovementPublicId'] ?? r['RemovalMovementPublicId']),
    qty: num(r['qty'] ?? r['Qty'], 1),
    conditionAtTeardown: parsePartCondition(r['conditionAtTeardown'] ?? r['ConditionAtTeardown']),
    storageLocationCode: nullableStr(r['storageLocationCode'] ?? r['StorageLocationCode']),
    actionTakenNotes: nullableStr(r['actionTakenNotes'] ?? r['ActionTakenNotes']),
    destination: parseLineDestination(r['destination'] ?? r['Destination']),
    destinationReferencePublicId: nullableStr(
      r['destinationReferencePublicId'] ?? r['DestinationReferencePublicId'],
    ),
    lineStatus: parseLineStatus(r['lineStatus'] ?? r['LineStatus']),
    reinstallSourceType: parseReinstallSource(r['reinstallSourceType'] ?? r['ReinstallSourceType']),
    reinstallMovementPublicId: nullableStr(r['reinstallMovementPublicId'] ?? r['ReinstallMovementPublicId']),
    reinstallDate: nullableStr(r['reinstallDate'] ?? r['ReinstallDate']),
  };
}

export function normalizeTeardownOrderDetail(raw: unknown): TeardownOrderDetailDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const linesRaw = (r['lines'] ?? r['Lines'] ?? []) as unknown[];
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    documentNo: str(r['documentNo'] ?? r['DocumentNo']),
    status: parseTeardownOrderStatus(r['status'] ?? r['Status']),
    reason: parseTeardownOrderReason(r['reason'] ?? r['Reason']),
    branchPublicId: str(r['branchPublicId'] ?? r['BranchPublicId']),
    warehousePublicId: str(r['warehousePublicId'] ?? r['WarehousePublicId']),
    parentAssetSerialPublicId: str(r['parentAssetSerialPublicId'] ?? r['ParentAssetSerialPublicId']),
    parentSerialNo: str(r['parentSerialNo'] ?? r['ParentSerialNo']),
    sourceBomPublicId: nullableStr(r['sourceBomPublicId'] ?? r['SourceBomPublicId']),
    linkedMaintenanceWorkOrderPublicId: nullableStr(
      r['linkedMaintenanceWorkOrderPublicId'] ?? r['LinkedMaintenanceWorkOrderPublicId'],
    ),
    createdAt: nullableStr(r['createdAt'] ?? r['CreatedAt']),
    updatedAt: nullableStr(r['updatedAt'] ?? r['UpdatedAt']),
    lines: linesRaw.map(normalizeLine),
  };
}

export function normalizeConfirmTeardownOrderResult(raw: unknown): ConfirmTeardownOrderResult {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    status: parseTeardownOrderStatus(r['status'] ?? r['Status']),
    linesProcessed: num(r['linesProcessed'] ?? r['LinesProcessed']),
  };
}

export function normalizeSerialGenealogyTraceItem(raw: unknown): SerialGenealogyTraceItemDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const lineStatusRaw = r['lineStatus'] ?? r['LineStatus'];
  const destinationRaw = r['destination'] ?? r['Destination'];
  return {
    occurredAt: str(r['occurredAt'] ?? r['OccurredAt']),
    eventType: str(r['eventType'] ?? r['EventType']),
    titleAr: str(r['titleAr'] ?? r['TitleAr']),
    titleEn: str(r['titleEn'] ?? r['TitleEn']),
    documentNo: nullableStr(r['documentNo'] ?? r['DocumentNo']),
    referencePublicId: nullableStr(r['referencePublicId'] ?? r['ReferencePublicId']),
    referenceEntityType:
      r['referenceEntityType'] != null || r['ReferenceEntityType'] != null
        ? num(r['referenceEntityType'] ?? r['ReferenceEntityType'])
        : null,
    serialStatus:
      r['serialStatus'] != null || r['SerialStatus'] != null
        ? num(r['serialStatus'] ?? r['SerialStatus'])
        : null,
    lineStatus: lineStatusRaw != null ? parseLineStatus(lineStatusRaw) : null,
    destination: destinationRaw != null ? parseLineDestination(destinationRaw) : null,
  };
}

export function normalizeSerialGenealogyTrace(raw: unknown): SerialGenealogyTraceItemDto[] {
  const list = (raw ?? []) as unknown[];
  return list.map(normalizeSerialGenealogyTraceItem);
}
