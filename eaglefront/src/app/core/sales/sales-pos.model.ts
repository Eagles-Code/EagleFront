export const ShiftStatus = {
  Open: 1,
  Closed: 2,
  Reconciled: 3,
} as const;

export type ShiftStatusValue = (typeof ShiftStatus)[keyof typeof ShiftStatus];

export const PosBarcodeSourceType = {
  Standard: 1,
  Scale: 2,
} as const;

export type PosBarcodeSourceTypeValue =
  (typeof PosBarcodeSourceType)[keyof typeof PosBarcodeSourceType];

export interface SalesPosShiftDto {
  publicId: string;
  code: string;
  branchPublicId: string;
  safePublicId: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  status: ShiftStatusValue;
  openedAt: string;
  openingBalance: number;
  closedAt?: string | null;
}

export interface PosShiftListItemDto extends SalesPosShiftDto {
  cashierNameAr: string;
  cashierNameEn: string;
}

export interface ProductSaleScanResultDto {
  productPublicId: string;
  productVariantPublicId?: string | null;
  defaultUnitPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  trackInventory: boolean;
  isLinkedToWarehouse: boolean;
  requiresVariantSelection: boolean;
  availableQtyInDefaultUnit?: number | null;
  availableBaseQty?: number | null;
  barcodeSourceType: PosBarcodeSourceTypeValue;
  parsedEmbeddedValue?: number | null;
  parsedEmbeddedValueType?: string | null;
}

export interface CreatePosDraftPayload {
  branchPublicId: string;
  warehousePublicId?: string | null;
  customerPartnerPublicId: string;
  currencyPublicId: string;
  shiftPublicId: string;
  invoiceDate: string;
  notesAr?: string | null;
  notesEn?: string | null;
  exchangeRate?: number;
}

export interface UpdatePosDraftHeaderPayload {
  paidAmount?: number;
  discountType?: number | null;
  discountValue?: number;
  discountAmount?: number;
  extraAmount?: number;
  isDelivery?: boolean;
  deliveryDriverEmployeePublicId?: string | null;
}

export interface PosLinePayload {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  barcodeSnapshot?: string | null;
  batchPublicId?: string | null;
  lineDiscountType?: number | null;
  lineDiscountValue?: number;
  taxes?: { taxRatePublicId: string; taxRateSnapshot: number; taxAmount: number }[] | null;
  serialNumbers?: string[] | null;
}

export interface OpenPosShiftPayload {
  branchPublicId: string;
  safePublicId: string;
  warehousePublicId: string;
  openingBalance: number;
}

export interface PosShiftsListQuery {
  branchPublicId: string;
  pageNumber: number;
  pageSize: number;
  status?: ShiftStatusValue | null;
  descending?: boolean;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface SalesLineAvailableQtyDto {
  trackInventory: boolean;
  availableQtyInUnit: number;
}

export interface SalesLineTrackingProductInfo {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  hasSerial: boolean;
  hasBatch: boolean;
  hasExpiry: boolean;
  trackInventory: boolean;
  productVariantPublicId?: string | null;
}

export interface SalesLineTrackingResult {
  batchPublicId?: string | null;
  batchNo?: string | null;
  serialNumbers: string[];
}
