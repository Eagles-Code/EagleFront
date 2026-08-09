export {
  DocumentStatus,
  PaymentStatus,
  ApprovalStatus,
  type DocumentStatusValue,
  type PaymentStatusValue,
  type ApprovalStatusValue,
} from './sales-invoice.model';

export const SalesReturnRefundMethod = {
  Cash: 1,
  BankTransfer: 2,
  Card: 3,
  Wallet: 4,
  Cheque: 5,
  Instapay: 6,
} as const;

export type SalesReturnRefundMethodValue =
  (typeof SalesReturnRefundMethod)[keyof typeof SalesReturnRefundMethod];

export interface SalesReturnListItemDto {
  publicId: string;
  documentNo: string;
  returnDate: string;
  customerNameAr: string;
  customerNameEn: string;
  originalSalesInvoicePublicId?: string | null;
  originalSalesInvoiceDocumentNo?: string | null;
  reasonAr?: string | null;
  reasonEn?: string | null;
  netTotal: number;
  refundAmount: number;
  currencyCode: string;
  status: import('./sales-invoice.model').DocumentStatusValue;
  paymentStatus: import('./sales-invoice.model').PaymentStatusValue;
  lineCount: number;
}

export interface SalesReturnLineDto {
  publicId: string;
  originalSalesInvoiceItemPublicId?: string | null;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
  unitPrice: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  taxRateSnapshot?: number | null;
  batchPublicId?: string | null;
  batchNo?: string | null;
  soldQty?: number | null;
  returnableQty?: number | null;
}

export interface SalesReturnAttachmentDto {
  publicId: string;
  salesReturnPublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export interface SalesReturnDetailDto {
  publicId: string;
  documentNo: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  warehousePublicId: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  customerPartnerPublicId: string;
  customerNameAr: string;
  customerNameEn: string;
  originalSalesInvoicePublicId?: string | null;
  originalSalesInvoiceDocumentNo?: string | null;
  currencyCode: string;
  costCenterPublicId?: string | null;
  returnDate: string;
  reasonAr?: string | null;
  reasonEn?: string | null;
  status: import('./sales-invoice.model').DocumentStatusValue;
  paymentStatus: import('./sales-invoice.model').PaymentStatusValue;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  netTotal: number;
  refundAmount: number;
  remainingAmount: number;
  postedAt?: string | null;
  rowVersion?: string | null;
  lines: SalesReturnLineDto[];
  attachments: SalesReturnAttachmentDto[];
}

export interface SalesReturnReasonBreakdownDto {
  reasonKey: string;
  reasonAr?: string | null;
  reasonEn?: string | null;
  documentCount: number;
  totalNetValue: number;
  percent: number;
}

export interface SalesReturnsSummaryDto {
  totalCount: number;
  draftCount: number;
  postedCount: number;
  totalPostedValue: number;
  returnPercentOfSales?: number | null;
  reasonBreakdown: SalesReturnReasonBreakdownDto[];
}

export interface SalesReturnsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string;
  branchPublicId?: string;
  customerPartnerPublicId?: string;
  status?: import('./sales-invoice.model').DocumentStatusValue;
  fromUtc?: string;
  toUtc?: string;
}

export type SalesReturnsSummaryQuery = Omit<
  SalesReturnsListQuery,
  'pageNumber' | 'pageSize' | 'search'
>;

export interface SalesReturnDraftLinePayload {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  qty: number;
  unitPrice: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  originalSalesInvoiceItemPublicId?: string | null;
  batchPublicId?: string | null;
}

export interface SalesReturnDraftPayload {
  branchPublicId: string;
  warehousePublicId: string;
  customerPartnerPublicId: string;
  originalSalesInvoicePublicId: string;
  costCenterPublicId?: string | null;
  returnDate: string;
  reasonAr?: string | null;
  reasonEn?: string | null;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  netTotal: number;
  refundAmount: number;
  lines: SalesReturnDraftLinePayload[];
  rowVersion?: string | null;
}

export interface PostSalesReturnRefundSplit {
  paymentMethod: SalesReturnRefundMethodValue;
  amount: number;
  safePublicId?: string | null;
  bankAccountPublicId?: string | null;
  electronicWalletPublicId?: string | null;
  paymentReferenceNo?: string | null;
}

export interface PostSalesReturnPayload {
  refundSplits?: PostSalesReturnRefundSplit[];
  refundSafePublicId?: string | null;
  idempotencyKey?: string;
}

export interface SalesReturnJournalPreviewLineDto {
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  debit: number;
  credit: number;
  isInventorySection: boolean;
}

export interface SalesReturnPostPreviewDto {
  isBalanced: boolean;
  totalDebit: number;
  totalCredit: number;
  journalLines: SalesReturnJournalPreviewLineDto[];
  inventoryLines: SalesReturnJournalPreviewLineDto[];
  inventoryNoticeAr?: string | null;
  inventoryNoticeEn?: string | null;
}

export interface SalesReturnPrintLineDto {
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  unitNameAr?: string | null;
  unitNameEn?: string | null;
  qty: number;
  unitPrice: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
}

export interface SalesReturnPrintDto {
  publicId: string;
  documentNo: string;
  status: import('./sales-invoice.model').DocumentStatusValue;
  returnDate: string;
  postedAt?: string | null;
  originalInvoiceDocumentNo?: string | null;
  customerCode?: string | null;
  customerNameAr?: string | null;
  customerNameEn?: string | null;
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
  lines: SalesReturnPrintLineDto[];
}
