import type { DocumentStatusValue } from './purchase-order.model';

export interface GoodsReceiptsListQuery {
  pageNumber: number;
  pageSize: number;
  purchaseOrderPublicId?: string;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface GoodsReceiptListItemDto {
  publicId: string;
  documentNo: string;
  receiptDate: string;
  supplierNameAr: string;
  supplierNameEn: string;
  purchaseOrderDocumentNo: string;
  status: DocumentStatusValue;
  lineCount: number;
  totalQty: number;
}

export interface GoodsReceiptLineDto {
  publicId: string;
  purchaseOrderItemPublicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
  orderedQty: number;
  previouslyReceivedQty: number;
  remainingQty: number;
  invoicedQty: number;
  pendingInvoiceQty: number;
  unitCost: number;
  lineCost: number;
  batchNo?: string | null;
  serialNo?: string | null;
}

export interface GoodsReceiptDetailDto {
  publicId: string;
  documentNo: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  supplierPartnerPublicId: string;
  supplierNameAr: string;
  supplierNameEn: string;
  purchaseOrderPublicId: string;
  purchaseOrderDocumentNo: string;
  receiptDate: string;
  status: DocumentStatusValue;
  qualityInspectionStatus: number;
  receivingNotesAr?: string | null;
  receivingNotesEn?: string | null;
  notesAr?: string | null;
  notesEn?: string | null;
  postedAt?: string | null;
  lines: GoodsReceiptLineDto[];
}

export interface GoodsReceiptLineInput {
  purchaseOrderItemPublicId: string;
  qty: number;
  batchNo?: string | null;
  expiryDate?: string | null;
  productionDate?: string | null;
  serialNo?: string | null;
}

export interface CreateGoodsReceiptDraftPayload {
  purchaseOrderPublicId: string;
  warehousePublicId?: string | null;
  receiptDate: string;
  qualityInspectionStatus?: number;
  receivingNotesAr?: string | null;
  receivingNotesEn?: string | null;
  notesAr?: string | null;
  notesEn?: string | null;
  lines: GoodsReceiptLineInput[];
}
