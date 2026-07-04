import type { PurchaseRequestBudgetContextDto } from './purchase-request.model';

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

export const PaymentStatus = {
  Unpaid: 1,
  PartiallyPaid: 2,
  Paid: 3,
  Refunded: 4,
  Overpaid: 5,
} as const;

export type PaymentStatusValue = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PurchaseSettlementTerms = {
  Cash: 1,
  Credit: 2,
} as const;

export type PurchaseSettlementTermsValue =
  (typeof PurchaseSettlementTerms)[keyof typeof PurchaseSettlementTerms];

/** TreasuryEnums.PaymentMethodType — subset used on purchase invoice post. */
export const PurchaseInvoicePaymentMethod = {
  Cash: 1,
  Card: 3,
  Wallet: 4,
  Cheque: 5,
  Instapay: 6,
} as const;

export type PurchaseInvoicePaymentMethodValue =
  (typeof PurchaseInvoicePaymentMethod)[keyof typeof PurchaseInvoicePaymentMethod];

export type PurchaseInvoiceBudgetContextDto = PurchaseRequestBudgetContextDto;

export interface PurchaseInvoiceListItemDto {
  publicId: string;
  documentNo: string;
  supplierInvoiceNo?: string | null;
  invoiceDate: string;
  supplierNameAr: string;
  supplierNameEn: string;
  netTotal: number;
  paidAmount: number;
  currencyCode: string;
  status: DocumentStatusValue;
  paymentStatus: PaymentStatusValue;
  settlementTerms: PurchaseSettlementTermsValue;
  lineCount: number;
}

export interface PurchaseInvoiceLineDto {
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
  returnedQty?: number;
  returnableQty?: number;
  unitCost: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  taxRateSnapshot?: number | null;
  batchPublicId?: string | null;
  batchNo?: string | null;
  productionDate?: string | null;
  expiryDate?: string | null;
  serialNo?: string | null;
}

export interface PurchaseInvoiceAttachmentDto {
  publicId: string;
  purchaseInvoicePublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export interface PurchaseInvoiceDetailDto {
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
  currencyPublicId: string;
  currencyCode: string;
  exchangeRate: number;
  settlementTerms: PurchaseSettlementTermsValue;
  invoiceDate: string;
  dueDate?: string | null;
  supplierInvoiceNo?: string | null;
  status: DocumentStatusValue;
  paymentStatus: PaymentStatusValue;
  subTotal: number;
  discountType?: number | null;
  discountValue: number;
  discountAmount: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
  paidAmount: number;
  remainingAmount: number;
  notesAr?: string | null;
  notesEn?: string | null;
  costCenterPublicId?: string | null;
  budgetContext?: PurchaseInvoiceBudgetContextDto | null;
  purchaseOrderPublicId?: string | null;
  purchaseOrderDocumentNo?: string | null;
  postedAt?: string | null;
  rowVersion?: string | null;
  lines: PurchaseInvoiceLineDto[];
  attachments: PurchaseInvoiceAttachmentDto[];
}

export interface PurchaseInvoicesSummaryDto {
  totalInvoices: number;
  unpaidCount: number;
  totalNetAmount: number;
  averageInvoiceValue: number;
}

export interface PurchaseInvoicesListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  status?: DocumentStatusValue | null;
  paymentStatus?: PaymentStatusValue | null;
  search?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface PurchaseInvoiceLineInput {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  qty: number;
  unitCost: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  batchPublicId?: string | null;
  batchNo?: string | null;
  productionDate?: string | null;
  expiryDate?: string | null;
  serialNo?: string | null;
  taxes?: { taxRatePublicId: string; taxRateSnapshot: number; taxAmount: number }[];
}

export interface PurchaseInvoiceDraftPayload {
  branchPublicId: string;
  warehousePublicId: string;
  supplierPartnerPublicId: string;
  currencyPublicId: string;
  settlementTerms: PurchaseSettlementTermsValue;
  invoiceDate: string;
  dueDate?: string | null;
  supplierInvoiceNo?: string | null;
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
  paidAmount: number;
  costCenterPublicId?: string | null;
  taxAccountPublicId?: string | null;
  discountAccountPublicId?: string | null;
  purchaseAccountPublicId?: string | null;
  purchaseOrderPublicId?: string | null;
  lines: PurchaseInvoiceLineInput[];
  rowVersion?: string | null;
}

export interface PostPurchaseInvoicePayload {
  paymentSafePublicId?: string | null;
  paymentBankAccountPublicId?: string | null;
  paymentElectronicWalletPublicId?: string | null;
  paymentMethod?: PurchaseInvoicePaymentMethodValue | null;
  paymentInstrumentNo?: string | null;
  idempotencyKey?: string | null;
}
