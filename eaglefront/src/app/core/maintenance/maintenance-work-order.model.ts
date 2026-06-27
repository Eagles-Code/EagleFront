export const MaintenanceWorkOrderStatus = {
  Open: 1,
  InProgress: 2,
  ReadyForInvoice: 3,
  Closed: 4,
} as const;

export type MaintenanceWorkOrderStatusValue =
  (typeof MaintenanceWorkOrderStatus)[keyof typeof MaintenanceWorkOrderStatus];

export interface MaintenanceWorkOrdersListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string;
  branchPublicId?: string;
  warehousePublicId?: string;
  customerPartnerPublicId?: string;
  status?: MaintenanceWorkOrderStatusValue;
  serialNo?: string;
}

export interface MaintenanceWorkOrderListItemDto {
  publicId: string;
  documentNo: string;
  createdAt: string;
  status: MaintenanceWorkOrderStatusValue;
  serialNo: string;
  customerNameAr: string;
  customerNameEn: string;
  deviceProductNameAr: string;
  deviceProductNameEn: string;
  branchNameAr: string;
  branchNameEn: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  partCount: number;
  partsTotal: number;
  linkedSalesInvoicePublicId?: string | null;
}

export interface MaintenanceWorkOrderPartLineDto {
  publicId: string;
  productPublicId: string;
  productVariantPublicId?: string | null;
  productNameAr: string;
  productNameEn: string;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  batchPublicId?: string | null;
  serialNumbers: string[];
  consumed: boolean;
}

export interface MaintenanceWorkOrderDetailDto {
  publicId: string;
  documentNo: string;
  status: MaintenanceWorkOrderStatusValue;
  createdAt: string;
  notesAr?: string | null;
  notesEn?: string | null;
  serialNo: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  customerPartnerPublicId: string;
  customerNameAr: string;
  customerNameEn: string;
  deviceProductPublicId: string;
  deviceProductNameAr: string;
  deviceProductNameEn: string;
  currencyPublicId: string;
  currencyCode: string;
  linkedSalesInvoicePublicId?: string | null;
  partsSubTotal: number;
  parts: MaintenanceWorkOrderPartLineDto[];
}

export interface MaintenanceWorkOrderSummaryDto {
  totalCount: number;
  openCount: number;
  inProgressCount: number;
  readyForInvoiceCount: number;
  closedCount: number;
}

export interface OpenMaintenanceWorkOrderBySerialDto {
  workOrderPublicId: string;
  workOrderNo: string;
}

export interface SerialInventoryTimelineItemDto {
  occurredAt: string;
  eventType: string;
  titleAr: string;
  titleEn: string;
  documentNo?: string | null;
  referencePublicId?: string | null;
  serialStatus?: number | null;
  movementType?: number | null;
  referenceEntityType?: number | null;
}

export interface CreateMaintenanceWorkOrderPayload {
  branchPublicId: string;
  warehousePublicId: string;
  customerPartnerPublicId: string;
  currencyPublicId: string;
  deviceProductPublicId: string;
  serialNo: string;
  notesAr?: string | null;
  notesEn?: string | null;
}

export interface AddMaintenanceWorkOrderPartPayload {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  qty: number;
  unitPrice: number;
  batchPublicId?: string | null;
  serialNumbers?: string[] | null;
}

export interface CreateMaintenanceInvoicePayload {
  invoiceDate: string;
  dueDate?: string | null;
  exchangeRate?: number;
  /** Amount paid up-front; anything less than the total leaves the remainder on account (credit). */
  paidAmount?: number | null;
  /** Optional payment voucher (image or PDF). */
  voucher?: File | null;
}
