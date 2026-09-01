import type { MaintenanceWorkOrderStatusValue } from './maintenance-work-order.model';

export interface MaintenanceInventoryListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  warehousePublicId?: string | null;
  productPublicId?: string | null;
  serialNo?: string | null;
}

export interface MaintenanceInventoryHistoryQuery extends MaintenanceInventoryListQuery {
  fromUtc?: string | null;
  toUtc?: string | null;
  inServiceOnly?: boolean | null;
  completedOnly?: boolean | null;
}

export interface MaintenanceInventoryHistoryPartDto {
  productPublicId: string;
  productNameAr: string;
  productNameEn: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
}

export interface MaintenanceInventoryHistoryItemDto {
  workOrderPublicId: string;
  documentNo: string;
  status: MaintenanceWorkOrderStatusValue;
  deviceProductPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  serialNo: string;
  customerNameAr: string;
  customerNameEn: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  enteredAt: string;
  exitedAt: string | null;
  daysInService: number | null;
  partsTotal: number;
  partCount: number;
  isInService: boolean;
  parts: MaintenanceInventoryHistoryPartDto[];
}

export interface MaintenanceInServiceByProductDto {
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  quantityInService: number;
}

export interface MaintenanceInServiceBySerialDto {
  serialPublicId: string;
  serialNo: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  customerNameAr: string;
  customerNameEn: string;
  workOrderPublicId: string | null;
  documentNo: string | null;
  receivedAt: string | null;
  daysInMaintenance: number;
}
