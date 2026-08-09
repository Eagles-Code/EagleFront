/** Fulfillment lifecycle (08-INVENTORY §5). */
export const InventoryTransferFulfillmentStatus = {
  Draft: 1,
  InTransit: 2,
  PartiallyReceived: 3,
  Received: 4,
  Cancelled: 5,
} as const;

export type InventoryTransferFulfillmentStatusValue =
  (typeof InventoryTransferFulfillmentStatus)[keyof typeof InventoryTransferFulfillmentStatus];

export interface InventoryTransferListItemDto {
  publicId: string;
  code: string;
  fromWarehousePublicId: string;
  fromWarehouseCode: string;
  fromWarehouseNameAr: string;
  fromWarehouseNameEn: string;
  toWarehousePublicId: string;
  toWarehouseCode: string;
  toWarehouseNameAr: string;
  toWarehouseNameEn: string;
  transferDate: string;
  fulfillmentStatus: InventoryTransferFulfillmentStatusValue;
  lineCount: number;
  totalQty: number;
  canCurrentUserReceive: boolean;
}

export interface InventoryTransferLineDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  productVariantCode: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  batchPublicId: string | null;
  batchNo: string | null;
  serialNo: string | null;
  expectedQty: number;
  receivedQty: number;
  remainingQty: number;
  lineNote: string | null;
}

export interface InventoryTransferDetailDto {
  publicId: string;
  code: string;
  fromWarehousePublicId: string;
  fromWarehouseCode: string;
  fromWarehouseNameAr: string;
  fromWarehouseNameEn: string;
  toWarehousePublicId: string;
  toWarehouseCode: string;
  toWarehouseNameAr: string;
  toWarehouseNameEn: string;
  transferDate: string;
  fulfillmentStatus: InventoryTransferFulfillmentStatusValue;
  transportResponsible: string | null;
  notes: string | null;
  receiptNotes: string | null;
  expectedArrivalUtc: string | null;
  shippingCostEstimate: number | null;
  hasTransportInsurance: boolean;
  postedAt: string | null;
  receivedAtUtc: string | null;
  postedByName: string | null;
  receivedByName: string | null;
  canCurrentUserReceive: boolean;
  stockRequestPublicId?: string | null;
  stockRequestCode?: string | null;
  lines: InventoryTransferLineDto[];
}

export interface InventoryTransfersSummaryDto {
  totalTransfers: number;
  pendingDrafts: number;
  mostActiveWarehousePublicId: string | null;
  mostActiveWarehouseNameAr: string | null;
  mostActiveWarehouseNameEn: string | null;
  incomingQty: number;
  outgoingQty: number;
}

export interface InventoryTransfersListQuery {
  pageNumber: number;
  pageSize: number;
  warehousePublicId?: string | null;
  status?: InventoryTransferFulfillmentStatusValue | null;
  fromUtc?: string | null;
  toUtc?: string | null;
  search?: string | null;
}

export type InventoryTransfersSummaryQuery = Omit<
  InventoryTransfersListQuery,
  'pageNumber' | 'pageSize'
>;

export interface InventoryTransferCreatePayload {
  fromWarehousePublicId: string;
  toWarehousePublicId: string;
  transferDate: string;
  stockRequestPublicId?: string | null;
}

export interface InventoryTransferUpdatePayload {
  transferDate: string;
  transportResponsible?: string | null;
  notes?: string | null;
  expectedArrivalUtc?: string | null;
  shippingCostEstimate?: number | null;
  hasTransportInsurance?: boolean;
}

export interface InventoryTransferLineCreatePayload {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  batchPublicId?: string | null;
  serialNo?: string | null;
  /** Some API versions expect an array (one serial per qty for serial-tracked lines). */
  serialNumbers?: string[] | null;
  qty: number;
}

export interface InventoryTransferLineUpdatePayload {
  unitPublicId: string;
  batchPublicId?: string | null;
  serialNo?: string | null;
  serialNumbers?: string[] | null;
  qty: number;
}

export interface InventoryTransferReceiveLinePayload {
  linePublicId: string;
  receivedQty: number;
  lineNote?: string | null;
}

export interface InventoryTransferReceivePayload {
  receivedAtUtc?: string | null;
  receiptNotes?: string | null;
  reportDiscrepancies: boolean;
  lines: InventoryTransferReceiveLinePayload[];
}
