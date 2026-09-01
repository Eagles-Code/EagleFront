import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import { parseMaintenanceWorkOrderStatus } from './maintenance-work-order-dto-normalize';
import type {
  MaintenanceInServiceByProductDto,
  MaintenanceInServiceBySerialDto,
  MaintenanceInventoryHistoryItemDto,
  MaintenanceInventoryHistoryPartDto,
} from './maintenance-inventory.model';

function asRecord(raw: unknown): Record<string, unknown> {
  return raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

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

function bool(o: Record<string, unknown>, camel: string, pascal: string): boolean {
  const v = o[camel] ?? o[pascal];
  return v === true || v === 'true' || v === 1 || v === '1';
}

function normalizePart(raw: unknown): MaintenanceInventoryHistoryPartDto {
  const o = asRecord(raw);
  return {
    productPublicId: normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    qty: num(o, 'qty', 'Qty'),
    unitPrice: num(o, 'unitPrice', 'UnitPrice'),
    lineTotal: num(o, 'lineTotal', 'LineTotal'),
  };
}

export function normalizeMaintenanceInventoryHistoryItem(raw: unknown): MaintenanceInventoryHistoryItemDto {
  const o = asRecord(raw);
  const partsRaw = o['parts'] ?? o['Parts'];
  const parts = Array.isArray(partsRaw) ? partsRaw.map(normalizePart) : [];
  return {
    workOrderPublicId: normalizeGuidString(str(o, 'workOrderPublicId', 'WorkOrderPublicId')),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    status: parseMaintenanceWorkOrderStatus(o['status'] ?? o['Status']),
    deviceProductPublicId: normalizeGuidString(str(o, 'deviceProductPublicId', 'DeviceProductPublicId')),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    serialNo: str(o, 'serialNo', 'SerialNo'),
    customerNameAr: str(o, 'customerNameAr', 'CustomerNameAr'),
    customerNameEn: str(o, 'customerNameEn', 'CustomerNameEn'),
    branchPublicId: normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    warehousePublicId: normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    enteredAt: str(o, 'enteredAt', 'EnteredAt'),
    exitedAt: strNull(o, 'exitedAt', 'ExitedAt'),
    daysInService: numNull(o, 'daysInService', 'DaysInService'),
    partsTotal: num(o, 'partsTotal', 'PartsTotal'),
    partCount: num(o, 'partCount', 'PartCount'),
    isInService: bool(o, 'isInService', 'IsInService'),
    parts,
  };
}

export function normalizePagedMaintenanceInventoryHistory(raw: unknown): PagedResult<MaintenanceInventoryHistoryItemDto> {
  const o = asRecord(raw);
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeMaintenanceInventoryHistoryItem) : [];
  const pageNumber = num(o, 'pageNumber', 'PageNumber', 1);
  const pageSize = num(o, 'pageSize', 'PageSize', items.length || 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  const totalPages = num(o, 'totalPages', 'TotalPages', pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0);
  return { items, pageNumber, pageSize, totalCount, totalPages };
}

export function normalizeMaintenanceInServiceByProduct(raw: unknown): MaintenanceInServiceByProductDto {
  const o = asRecord(raw);
  return {
    productPublicId: normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    branchPublicId: normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    warehousePublicId: normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    quantityInService: num(o, 'quantityInService', 'QuantityInService'),
  };
}

export function normalizePagedMaintenanceInServiceByProduct(raw: unknown): PagedResult<MaintenanceInServiceByProductDto> {
  const o = asRecord(raw);
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeMaintenanceInServiceByProduct) : [];
  const pageNumber = num(o, 'pageNumber', 'PageNumber', 1);
  const pageSize = num(o, 'pageSize', 'PageSize', items.length || 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  const totalPages = num(o, 'totalPages', 'TotalPages', pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0);
  return { items, pageNumber, pageSize, totalCount, totalPages };
}

export function normalizeMaintenanceInServiceBySerial(raw: unknown): MaintenanceInServiceBySerialDto {
  const o = asRecord(raw);
  return {
    serialPublicId: normalizeGuidString(str(o, 'serialPublicId', 'SerialPublicId')),
    serialNo: str(o, 'serialNo', 'SerialNo'),
    productPublicId: normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    branchPublicId: normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    warehousePublicId: normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    customerNameAr: str(o, 'customerNameAr', 'CustomerNameAr'),
    customerNameEn: str(o, 'customerNameEn', 'CustomerNameEn'),
    workOrderPublicId: strNull(o, 'workOrderPublicId', 'WorkOrderPublicId'),
    documentNo: strNull(o, 'documentNo', 'DocumentNo'),
    receivedAt: strNull(o, 'receivedAt', 'ReceivedAt'),
    daysInMaintenance: num(o, 'daysInMaintenance', 'DaysInMaintenance'),
  };
}

export function normalizePagedMaintenanceInServiceBySerial(raw: unknown): PagedResult<MaintenanceInServiceBySerialDto> {
  const o = asRecord(raw);
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeMaintenanceInServiceBySerial) : [];
  const pageNumber = num(o, 'pageNumber', 'PageNumber', 1);
  const pageSize = num(o, 'pageSize', 'PageSize', items.length || 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  const totalPages = num(o, 'totalPages', 'TotalPages', pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0);
  return { items, pageNumber, pageSize, totalCount, totalPages };
}
