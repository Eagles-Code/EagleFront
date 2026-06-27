import type { PaymentMethodValue } from '../treasury/payment-method.util';

export const InvoicePaymentKind = {
  Sales: 1,
  Purchase: 2,
} as const;

export type InvoicePaymentKindValue = (typeof InvoicePaymentKind)[keyof typeof InvoicePaymentKind];

export const InvoicePaymentKindFilter = {
  All: 0,
  Sales: 1,
  Purchase: 2,
} as const;

export type InvoicePaymentKindFilterValue =
  (typeof InvoicePaymentKindFilter)[keyof typeof InvoicePaymentKindFilter];

export const InvoicePaymentDisplayStatus = {
  Completed: 1,
  PendingVerification: 2,
} as const;

export type InvoicePaymentDisplayStatusValue =
  (typeof InvoicePaymentDisplayStatus)[keyof typeof InvoicePaymentDisplayStatus];

export interface InvoicePaymentListItemDto {
  publicId: string;
  journalEntryPublicId: string | null;
  invoicePublicId: string;
  invoiceDocumentNo: string;
  invoiceKind: InvoicePaymentKindValue;
  partnerNameAr: string | null;
  partnerNameEn: string | null;
  paymentDate: string;
  amount: number;
  paymentMethod: PaymentMethodValue;
  instrumentLabelAr: string | null;
  instrumentLabelEn: string | null;
  status: InvoicePaymentDisplayStatusValue;
  currencyCode: string;
  branchPublicId: string;
}

export interface InvoicePaymentByInvoiceItemDto {
  publicId: string;
  paymentDate: string;
  amount: number;
  paymentMethod: PaymentMethodValue;
  status: InvoicePaymentDisplayStatusValue;
  instrumentLabelAr: string | null;
  instrumentLabelEn: string | null;
}

export interface InvoicePaymentSummaryDto {
  totalPaymentsAmount: number;
  monthOverMonthPercent: number | null;
  pendingPaymentsAmount: number;
  pendingCount: number;
  topPaymentMethod: PaymentMethodValue | null;
  topPaymentMethodSharePercent: number;
  availableBalance: number;
  balanceUpdatedAt: string;
  cashFlowInsightPercent: number;
}

export interface InvoicePaymentAlertDto {
  alertType: string;
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
  referenceDocumentNo: string | null;
  referencePublicId: string | null;
}

export interface InvoicePaymentSplitInput {
  amount: number;
  paymentMethod: PaymentMethodValue;
  safePublicId?: string | null;
  bankAccountPublicId?: string | null;
  electronicWalletPublicId?: string | null;
  paymentReferenceNo?: string | null;
}

export interface RecordInvoicePaymentPayload {
  splits: InvoicePaymentSplitInput[];
  paymentDate?: string | null;
  notes?: string | null;
  idempotencyKey?: string | null;
}

export interface RecordInvoicePaymentResultDto {
  journalEntryPublicId: string;
  invoicePaymentPublicIds: string[];
  treasuryTransactionPublicIds: string[];
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: number;
  invoiceDocumentNo: string;
}

export interface InvoicePaymentAttachmentDto {
  publicId: string;
  journalEntryPublicId: string;
  fileName: string;
  fileSize: number;
  uploadedAt: string;
}

export interface InvoicePaymentsListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  from?: string | null;
  to?: string | null;
  paymentMethod?: PaymentMethodValue | null;
  invoiceKind?: InvoicePaymentKindFilterValue;
  search?: string | null;
}
