export const DocumentStatus = {
  Draft: 1,
  PendingApproval: 2,
  Approved: 3,
  Posted: 4,
  Cancelled: 5,
  Closed: 6,
  UnderDelivery: 7,
} as const;

export type DocumentStatusValue = (typeof DocumentStatus)[keyof typeof DocumentStatus];

export interface PurchaseOrderListItemDto {
  publicId: string;
  documentNo: string;
  orderDate: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  supplierPartnerPublicId: string;
  supplierNameAr: string;
  supplierNameEn: string;
  expectedDeliveryDate?: string | null;
  netTotal: number;
  currencyCode: string;
  status: DocumentStatusValue;
  lineCount: number;
  purchaseRequestPublicId?: string | null;
  purchaseRequestDocumentNo?: string | null;
}

export interface PurchaseOrderLineDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
  receivedQty?: number;
  invoicedQty?: number;
  closedQty?: number;
  remainingToReceive?: number;
  remainingToInvoice?: number;
  unitCost: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
}

export interface PurchaseOrderAttachmentDto {
  publicId: string;
  purchaseOrderPublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export interface PurchaseOrderDetailDto {
  publicId: string;
  documentNo: string;
  purchaseRequestPublicId?: string | null;
  purchaseRequestDocumentNo?: string | null;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  supplierPartnerPublicId: string;
  supplierNameAr: string;
  supplierNameEn: string;
  currencyPublicId: string;
  currencyCode: string;
  exchangeRate: number;
  orderDate: string;
  expectedDeliveryDate?: string | null;
  status: DocumentStatusValue;
  subTotal: number;
  discountType?: number | null;
  discountValue: number;
  discountAmount: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
  orderedQty?: number;
  receivedQty?: number;
  invoicedQty?: number;
  remainingToReceive?: number;
  remainingToInvoice?: number;
  progressPercent?: number;
  notesAr?: string | null;
  notesEn?: string | null;
  costCenterPublicId?: string | null;
  rowVersion?: string | null;
  lines: PurchaseOrderLineDto[];
  attachments: PurchaseOrderAttachmentDto[];
}

export interface PurchaseOrdersSummaryDto {
  totalOrders: number;
  pendingPostingCount: number;
  underDeliveryCount: number;
  cancelledCount: number;
}

export interface PurchaseOrdersListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  status?: DocumentStatusValue | null;
  search?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
  availableForInvoiceLink?: boolean;
  forInvoicePublicId?: string | null;
  availableForGoodsReceipt?: boolean;
}

export type PurchaseOrdersSummaryQuery = Omit<
  PurchaseOrdersListQuery,
  'pageNumber' | 'pageSize' | 'search' | 'availableForInvoiceLink' | 'forInvoicePublicId' | 'availableForGoodsReceipt'
>;

export interface PurchaseOrderLineInput {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  qty: number;
  unitCost: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  taxes?: { taxRatePublicId: string; taxRateSnapshot: number; taxAmount: number }[];
}

export interface PurchaseOrderDraftPayload {
  purchaseRequestPublicId?: string | null;
  branchPublicId: string;
  warehousePublicId: string;
  supplierPartnerPublicId: string;
  currencyPublicId: string;
  orderDate: string;
  expectedDeliveryDate?: string | null;
  notesAr?: string | null;
  notesEn?: string | null;
  exchangeRate: number;
  subTotal: number;
  discountType?: number | null;
  discountValue: number;
  discountAmount: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
  costCenterPublicId?: string | null;
  lines: PurchaseOrderLineInput[];
  rowVersion?: string | null;
}
