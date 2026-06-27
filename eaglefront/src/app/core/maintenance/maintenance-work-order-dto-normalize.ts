import { parseApiEnum } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import {
  MaintenanceWorkOrderStatus,
  type MaintenanceWorkOrderDetailDto,
  type MaintenanceWorkOrderListItemDto,
  type MaintenanceWorkOrderPartLineDto,
  type MaintenanceWorkOrderStatusValue,
  type MaintenanceWorkOrderSummaryDto,
  type OpenMaintenanceWorkOrderBySerialDto,
  type SerialInventoryTimelineItemDto,
} from './maintenance-work-order.model';

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v == null ? fallback : String(v);
}

const MAINTENANCE_WO_STATUS_BY_NAME: Record<string, MaintenanceWorkOrderStatusValue> = {
  Open: MaintenanceWorkOrderStatus.Open,
  InProgress: MaintenanceWorkOrderStatus.InProgress,
  ReadyForInvoice: MaintenanceWorkOrderStatus.ReadyForInvoice,
  Closed: MaintenanceWorkOrderStatus.Closed,
};

function status(v: unknown): MaintenanceWorkOrderStatusValue {
  return parseApiEnum(v, MAINTENANCE_WO_STATUS_BY_NAME, MaintenanceWorkOrderStatus.Open);
}

export function normalizeMaintenanceWorkOrderListItem(raw: unknown): MaintenanceWorkOrderListItemDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    documentNo: str(r['documentNo'] ?? r['DocumentNo']),
    createdAt: str(r['createdAt'] ?? r['CreatedAt']),
    status: status(r['status'] ?? r['Status']),
    serialNo: str(r['serialNo'] ?? r['SerialNo']),
    customerNameAr: str(r['customerNameAr'] ?? r['CustomerNameAr']),
    customerNameEn: str(r['customerNameEn'] ?? r['CustomerNameEn']),
    deviceProductNameAr: str(r['deviceProductNameAr'] ?? r['DeviceProductNameAr']),
    deviceProductNameEn: str(r['deviceProductNameEn'] ?? r['DeviceProductNameEn']),
    branchNameAr: str(r['branchNameAr'] ?? r['BranchNameAr']),
    branchNameEn: str(r['branchNameEn'] ?? r['BranchNameEn']),
    warehouseNameAr: str(r['warehouseNameAr'] ?? r['WarehouseNameAr']),
    warehouseNameEn: str(r['warehouseNameEn'] ?? r['WarehouseNameEn']),
    partCount: num(r['partCount'] ?? r['PartCount']),
    partsTotal: num(r['partsTotal'] ?? r['PartsTotal']),
    linkedSalesInvoicePublicId: (r['linkedSalesInvoicePublicId'] ?? r['LinkedSalesInvoicePublicId']) as
      | string
      | null
      | undefined,
  };
}

export function normalizePagedMaintenanceWorkOrders(raw: unknown): PagedResult<MaintenanceWorkOrderListItemDto> {
  const r = (raw ?? {}) as Record<string, unknown>;
  const itemsRaw = (r['items'] ?? r['Items'] ?? []) as unknown[];
  const pageSize = num(r['pageSize'] ?? r['PageSize'], 10);
  const totalCount = num(r['totalCount'] ?? r['TotalCount']);
  const totalPages =
    num(r['totalPages'] ?? r['TotalPages']) ||
    (pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0);
  return {
    items: itemsRaw.map(normalizeMaintenanceWorkOrderListItem),
    pageNumber: num(r['pageNumber'] ?? r['PageNumber'], 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

function normalizePart(raw: unknown): MaintenanceWorkOrderPartLineDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const serials = (r['serialNumbers'] ?? r['SerialNumbers'] ?? []) as unknown[];
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    productPublicId: str(r['productPublicId'] ?? r['ProductPublicId']),
    productVariantPublicId: (r['productVariantPublicId'] ?? r['ProductVariantPublicId']) as string | null | undefined,
    productNameAr: str(r['productNameAr'] ?? r['ProductNameAr']),
    productNameEn: str(r['productNameEn'] ?? r['ProductNameEn']),
    unitPublicId: str(r['unitPublicId'] ?? r['UnitPublicId']),
    unitNameAr: str(r['unitNameAr'] ?? r['UnitNameAr']),
    unitNameEn: str(r['unitNameEn'] ?? r['UnitNameEn']),
    qty: num(r['qty'] ?? r['Qty']),
    unitPrice: num(r['unitPrice'] ?? r['UnitPrice']),
    lineTotal: num(r['lineTotal'] ?? r['LineTotal']),
    batchPublicId: (r['batchPublicId'] ?? r['BatchPublicId']) as string | null | undefined,
    serialNumbers: serials.map((s) => str(s)),
    consumed: Boolean(r['consumed'] ?? r['Consumed']),
  };
}

export function normalizeMaintenanceWorkOrderDetail(raw: unknown): MaintenanceWorkOrderDetailDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  const partsRaw = (r['parts'] ?? r['Parts'] ?? []) as unknown[];
  return {
    publicId: str(r['publicId'] ?? r['PublicId']),
    documentNo: str(r['documentNo'] ?? r['DocumentNo']),
    status: status(r['status'] ?? r['Status']),
    createdAt: str(r['createdAt'] ?? r['CreatedAt']),
    notesAr: (r['notesAr'] ?? r['NotesAr']) as string | null | undefined,
    notesEn: (r['notesEn'] ?? r['NotesEn']) as string | null | undefined,
    serialNo: str(r['serialNo'] ?? r['SerialNo']),
    branchPublicId: str(r['branchPublicId'] ?? r['BranchPublicId']),
    branchNameAr: str(r['branchNameAr'] ?? r['BranchNameAr']),
    branchNameEn: str(r['branchNameEn'] ?? r['BranchNameEn']),
    warehousePublicId: str(r['warehousePublicId'] ?? r['WarehousePublicId']),
    warehouseNameAr: str(r['warehouseNameAr'] ?? r['WarehouseNameAr']),
    warehouseNameEn: str(r['warehouseNameEn'] ?? r['WarehouseNameEn']),
    customerPartnerPublicId: str(r['customerPartnerPublicId'] ?? r['CustomerPartnerPublicId']),
    customerNameAr: str(r['customerNameAr'] ?? r['CustomerNameAr']),
    customerNameEn: str(r['customerNameEn'] ?? r['CustomerNameEn']),
    deviceProductPublicId: str(r['deviceProductPublicId'] ?? r['DeviceProductPublicId']),
    deviceProductNameAr: str(r['deviceProductNameAr'] ?? r['DeviceProductNameAr']),
    deviceProductNameEn: str(r['deviceProductNameEn'] ?? r['DeviceProductNameEn']),
    currencyPublicId: str(r['currencyPublicId'] ?? r['CurrencyPublicId']),
    currencyCode: str(r['currencyCode'] ?? r['CurrencyCode']),
    linkedSalesInvoicePublicId: (r['linkedSalesInvoicePublicId'] ?? r['LinkedSalesInvoicePublicId']) as
      | string
      | null
      | undefined,
    partsSubTotal: num(r['partsSubTotal'] ?? r['PartsSubTotal']),
    parts: partsRaw.map(normalizePart),
  };
}

export function normalizeMaintenanceWorkOrderSummary(raw: unknown): MaintenanceWorkOrderSummaryDto {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    totalCount: num(r['totalCount'] ?? r['TotalCount']),
    openCount: num(r['openCount'] ?? r['OpenCount']),
    inProgressCount: num(r['inProgressCount'] ?? r['InProgressCount']),
    readyForInvoiceCount: num(r['readyForInvoiceCount'] ?? r['ReadyForInvoiceCount']),
    closedCount: num(r['closedCount'] ?? r['ClosedCount']),
  };
}

export function normalizeOpenBySerial(raw: unknown): OpenMaintenanceWorkOrderBySerialDto | null {
  if (!raw) return null;
  const r = raw as Record<string, unknown>;
  return {
    workOrderPublicId: str(r['workOrderPublicId'] ?? r['WorkOrderPublicId']),
    workOrderNo: str(r['workOrderNo'] ?? r['WorkOrderNo']),
  };
}

export function normalizeSerialTimeline(raw: unknown): SerialInventoryTimelineItemDto[] {
  const list = (raw ?? []) as unknown[];
  return list.map((item) => {
    const r = (item ?? {}) as Record<string, unknown>;
    return {
      occurredAt: str(r['occurredAt'] ?? r['OccurredAt']),
      eventType: str(r['eventType'] ?? r['EventType']),
      titleAr: str(r['titleAr'] ?? r['TitleAr']),
      titleEn: str(r['titleEn'] ?? r['TitleEn']),
      documentNo: (r['documentNo'] ?? r['DocumentNo']) as string | null | undefined,
      referencePublicId: (r['referencePublicId'] ?? r['ReferencePublicId']) as string | null | undefined,
      serialStatus: (r['serialStatus'] ?? r['SerialStatus']) as number | null | undefined,
      movementType: (r['movementType'] ?? r['MovementType']) as number | null | undefined,
      referenceEntityType: (r['referenceEntityType'] ?? r['ReferenceEntityType']) as number | null | undefined,
    };
  });
}
