export {
  DocumentStatus,
  PaymentStatus,
  PurchaseSettlementTerms,
  type DocumentStatusValue,
  type PaymentStatusValue,
  type PurchaseSettlementTermsValue,
} from './purchase-invoice.model';

export interface PurchaseReturnListItemDto {
  publicId: string;
  documentNo: string;
  returnDate: string;
  supplierNameAr: string;
  supplierNameEn: string;
  originalPurchaseInvoicePublicId?: string | null;
  originalPurchaseInvoiceDocumentNo?: string | null;
  reasonAr?: string | null;
  reasonEn?: string | null;
  netTotal: number;
  refundAmount: number;
  currencyCode: string;
  status: import('./purchase-invoice.model').DocumentStatusValue;
  paymentStatus: import('./purchase-invoice.model').PaymentStatusValue;
  settlementTerms: import('./purchase-invoice.model').PurchaseSettlementTermsValue;
  lineCount: number;
}

export interface PurchaseReturnLineDto {
  publicId: string;
  originalPurchaseInvoiceItemPublicId?: string | null;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
  unitCost: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  taxRateSnapshot?: number | null;
  batchPublicId?: string | null;
  batchNo?: string | null;
  receivedQty?: number | null;
  returnableQty?: number | null;
}

export interface PurchaseReturnAttachmentDto {
  publicId: string;
  purchaseReturnPublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export interface PurchaseReturnDetailDto {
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
  originalPurchaseInvoicePublicId?: string | null;
  originalPurchaseInvoiceDocumentNo?: string | null;
  currencyCode: string;
  settlementTerms: import('./purchase-invoice.model').PurchaseSettlementTermsValue;
  returnDate: string;
  reasonAr?: string | null;
  reasonEn?: string | null;
  status: import('./purchase-invoice.model').DocumentStatusValue;
  paymentStatus: import('./purchase-invoice.model').PaymentStatusValue;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  netTotal: number;
  refundAmount: number;
  remainingAmount: number;
  costCenterPublicId?: string | null;
  postedAt?: string | null;
  rowVersion?: string | null;
  lines: PurchaseReturnLineDto[];
  attachments: PurchaseReturnAttachmentDto[];
}

export interface PurchaseReturnReasonBreakdownDto {
  reasonKey: string;
  reasonAr?: string | null;
  reasonEn?: string | null;
  documentCount: number;
  totalNetValue: number;
  percent: number;
}

export interface PurchaseReturnsSummaryDto {
  totalCount: number;
  draftCount: number;
  postedCount: number;
  totalPostedValue: number;
  returnPercentOfPurchases?: number | null;
  reasonBreakdown: PurchaseReturnReasonBreakdownDto[];
}

export interface PurchaseReturnsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string;
  branchPublicId?: string;
  supplierPartnerPublicId?: string;
  status?: import('./purchase-invoice.model').DocumentStatusValue;
  fromUtc?: string;
  toUtc?: string;
}

export type PurchaseReturnsSummaryQuery = Omit<
  PurchaseReturnsListQuery,
  'pageNumber' | 'pageSize' | 'search'
>;

export interface PurchaseReturnDraftLinePayload {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  qty: number;
  unitCost: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  originalPurchaseInvoiceItemPublicId?: string | null;
  batchPublicId?: string | null;
}

export interface PurchaseReturnDraftPayload {
  branchPublicId: string;
  warehousePublicId: string;
  supplierPartnerPublicId: string;
  originalPurchaseInvoicePublicId: string;
  settlementTerms: import('./purchase-invoice.model').PurchaseSettlementTermsValue;
  returnDate: string;
  reasonAr?: string | null;
  reasonEn?: string | null;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  netTotal: number;
  refundAmount: number;
  costCenterPublicId?: string | null;
  lines: PurchaseReturnDraftLinePayload[];
  rowVersion?: string | null;
}

export interface PostPurchaseReturnPayload {
  refundSafePublicId?: string | null;
  refundPaymentMethod?: number | null;
  refundBankAccountPublicId?: string | null;
  refundPaymentInstrumentNo?: string | null;
  idempotencyKey?: string;
}

export interface PurchaseReturnJournalPreviewLineDto {
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  debit: number;
  credit: number;
  isInventorySection: boolean;
}

export interface PurchaseReturnPostPreviewDto {
  isBalanced: boolean;
  totalDebit: number;
  totalCredit: number;
  journalLines: PurchaseReturnJournalPreviewLineDto[];
  inventoryLines: PurchaseReturnJournalPreviewLineDto[];
  inventoryNoticeAr?: string | null;
  inventoryNoticeEn?: string | null;
}

export interface PurchaseReturnPrintLineDto {
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  unitNameAr?: string | null;
  unitNameEn?: string | null;
  qty: number;
  unitCost: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
}

export interface PurchaseReturnPrintDto {
  publicId: string;
  documentNo: string;
  status: import('./purchase-invoice.model').DocumentStatusValue;
  returnDate: string;
  postedAt?: string | null;
  originalInvoiceDocumentNo?: string | null;
  supplierCode?: string | null;
  supplierNameAr?: string | null;
  supplierNameEn?: string | null;
  currencyCode?: string | null;
  branchNameAr?: string | null;
  branchNameEn?: string | null;
  warehouseNameAr?: string | null;
  warehouseNameEn?: string | null;
  reasonAr?: string | null;
  reasonEn?: string | null;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  netTotal: number;
  refundAmount: number;
  remainingAmount: number;
  lines: PurchaseReturnPrintLineDto[];
}
