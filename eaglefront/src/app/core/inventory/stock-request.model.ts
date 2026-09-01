export const StockRequestStatus = {
  Draft: 1,
  Submitted: 2,
  UnderReview: 3,
  Approved: 4,
  Rejected: 5,
  PartiallyApproved: 6,
  TransferCreated: 7,
  Completed: 8,
  Cancelled: 9,
} as const;

export type StockRequestStatusValue = (typeof StockRequestStatus)[keyof typeof StockRequestStatus];

export interface StockRequestListItemDto {
  publicId: string;
  code: string;
  requestingWarehousePublicId: string;
  requestingWarehouseCode: string;
  requestingWarehouseNameAr: string;
  requestingWarehouseNameEn: string;
  supplyingWarehousePublicId: string;
  supplyingWarehouseCode: string;
  supplyingWarehouseNameAr: string;
  supplyingWarehouseNameEn: string;
  status: StockRequestStatusValue;
  requestedAt: string;
  submittedAt?: string | null;
  requestedByName: string;
  lineCount: number;
  totalRequestedQty: number;
}

export interface StockRequestLineDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId?: string | null;
  productVariantCode?: string | null;
  requestedQty: number;
  approvedQty: number;
  notes?: string | null;
  serialNo?: string | null;
}

export interface StockRequestDetailDto {
  publicId: string;
  code: string;
  requestingWarehousePublicId: string;
  requestingWarehouseCode: string;
  requestingWarehouseNameAr: string;
  requestingWarehouseNameEn: string;
  supplyingWarehousePublicId: string;
  supplyingWarehouseCode: string;
  supplyingWarehouseNameAr: string;
  supplyingWarehouseNameEn: string;
  status: StockRequestStatusValue;
  requestedAt: string;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
  requestedByName: string;
  reviewedByName?: string | null;
  inventoryTransferPublicId?: string | null;
  lines: StockRequestLineDto[];
}

export interface StockRequestsSummaryDto {
  totalRequests: number;
  pendingDrafts: number;
  pendingReview: number;
  approvedCount: number;
}

export interface StockRequestsListQuery {
  pageNumber: number;
  pageSize: number;
  warehousePublicId?: string | null;
  status?: StockRequestStatusValue | null;
  linkableOnly?: boolean;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export type StockRequestsSummaryQuery = Omit<
  StockRequestsListQuery,
  'pageNumber' | 'pageSize' | 'linkableOnly'
>;
