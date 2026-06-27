import type { PagedResult } from '../models/api-response.model';
import type {
  InvoicePaymentAlertDto,
  InvoicePaymentAttachmentDto,
  InvoicePaymentByInvoiceItemDto,
  InvoicePaymentDisplayStatusValue,
  InvoicePaymentKindValue,
  InvoicePaymentListItemDto,
  InvoicePaymentSummaryDto,
  RecordInvoicePaymentResultDto,
} from '../models/invoice-payment.model';
import {
  InvoicePaymentDisplayStatus,
  InvoicePaymentKind,
} from '../models/invoice-payment.model';
import { PaymentMethod, type PaymentMethodValue } from './payment-method.util';
import { pickField, tryParseApiEnum } from '../api/parse-api-enum';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

const KIND_NAMES: Record<string, InvoicePaymentKindValue> = {
  Sales: InvoicePaymentKind.Sales,
  Purchase: InvoicePaymentKind.Purchase,
};

const STATUS_NAMES: Record<string, InvoicePaymentDisplayStatusValue> = {
  Completed: InvoicePaymentDisplayStatus.Completed,
  PendingVerification: InvoicePaymentDisplayStatus.PendingVerification,
};

const PAYMENT_METHOD_NAMES: Record<string, PaymentMethodValue> = {
  Cash: PaymentMethod.Cash,
  BankTransfer: PaymentMethod.BankTransfer,
  Card: PaymentMethod.Card,
  Wallet: PaymentMethod.Wallet,
  Cheque: PaymentMethod.Cheque,
  Instapay: PaymentMethod.Instapay,
};

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  return v === null || v === undefined ? '' : String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return null;
  return String(v).trim() || null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string): number {
  const v = o[camel] ?? o[pascal];
  return v === null || v === undefined ? 0 : Number(v);
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function guid(o: Record<string, unknown>, camel: string, pascal: string): string {
  return normalizeGuidString(str(o, camel, pascal));
}

function guidNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const raw = strNull(o, camel, pascal);
  return raw ? normalizeGuidString(raw) : null;
}

export function normalizeInvoicePaymentListItem(raw: unknown): InvoicePaymentListItemDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    journalEntryPublicId: guidNull(o, 'journalEntryPublicId', 'JournalEntryPublicId'),
    invoicePublicId: guid(o, 'invoicePublicId', 'InvoicePublicId'),
    invoiceDocumentNo: str(o, 'invoiceDocumentNo', 'InvoiceDocumentNo'),
    invoiceKind: tryParseApiEnum(pickField(o, 'invoiceKind', 'InvoiceKind'), KIND_NAMES) ?? InvoicePaymentKind.Sales,
    partnerNameAr: strNull(o, 'partnerNameAr', 'PartnerNameAr'),
    partnerNameEn: strNull(o, 'partnerNameEn', 'PartnerNameEn'),
    paymentDate: str(o, 'paymentDate', 'PaymentDate'),
    amount: num(o, 'amount', 'Amount'),
    paymentMethod:
      tryParseApiEnum(pickField(o, 'paymentMethod', 'PaymentMethod'), PAYMENT_METHOD_NAMES) ?? PaymentMethod.Cash,
    instrumentLabelAr: strNull(o, 'instrumentLabelAr', 'InstrumentLabelAr'),
    instrumentLabelEn: strNull(o, 'instrumentLabelEn', 'InstrumentLabelEn'),
    status: tryParseApiEnum(pickField(o, 'status', 'Status'), STATUS_NAMES) ?? InvoicePaymentDisplayStatus.Completed,
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    branchPublicId: guid(o, 'branchPublicId', 'BranchPublicId'),
  };
}

export function normalizePagedInvoicePaymentResult(raw: unknown): PagedResult<InvoicePaymentListItemDto> {
  const o = (raw ?? {}) as Record<string, unknown>;
  const items = ((o['items'] ?? o['Items']) as unknown[]) ?? [];
  const pageNumber = num(o, 'pageNumber', 'PageNumber') || 1;
  const pageSize = num(o, 'pageSize', 'PageSize') || 10;
  const totalCount = num(o, 'totalCount', 'TotalCount');
  return {
    items: items.map(normalizeInvoicePaymentListItem),
    pageNumber,
    pageSize,
    totalCount,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export function normalizeInvoicePaymentSummary(raw: unknown): InvoicePaymentSummaryDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  const topMethod = pickField(o, 'topPaymentMethod', 'TopPaymentMethod');
  return {
    totalPaymentsAmount: num(o, 'totalPaymentsAmount', 'TotalPaymentsAmount'),
    monthOverMonthPercent: numNull(o, 'monthOverMonthPercent', 'MonthOverMonthPercent'),
    pendingPaymentsAmount: num(o, 'pendingPaymentsAmount', 'PendingPaymentsAmount'),
    pendingCount: num(o, 'pendingCount', 'PendingCount'),
    topPaymentMethod:
      topMethod === null || topMethod === undefined
        ? null
        : tryParseApiEnum(topMethod, PAYMENT_METHOD_NAMES),
    topPaymentMethodSharePercent: num(o, 'topPaymentMethodSharePercent', 'TopPaymentMethodSharePercent'),
    availableBalance: num(o, 'availableBalance', 'AvailableBalance'),
    balanceUpdatedAt: str(o, 'balanceUpdatedAt', 'BalanceUpdatedAt'),
    cashFlowInsightPercent: num(o, 'cashFlowInsightPercent', 'CashFlowInsightPercent'),
  };
}

export function normalizeInvoicePaymentAlert(raw: unknown): InvoicePaymentAlertDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    alertType: str(o, 'alertType', 'AlertType'),
    titleAr: str(o, 'titleAr', 'TitleAr'),
    titleEn: str(o, 'titleEn', 'TitleEn'),
    messageAr: str(o, 'messageAr', 'MessageAr'),
    messageEn: str(o, 'messageEn', 'MessageEn'),
    referenceDocumentNo: strNull(o, 'referenceDocumentNo', 'ReferenceDocumentNo'),
    referencePublicId: guidNull(o, 'referencePublicId', 'ReferencePublicId'),
  };
}

export function normalizeInvoicePaymentByInvoiceItem(raw: unknown): InvoicePaymentByInvoiceItemDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    paymentDate: str(o, 'paymentDate', 'PaymentDate'),
    amount: num(o, 'amount', 'Amount'),
    paymentMethod:
      tryParseApiEnum(pickField(o, 'paymentMethod', 'PaymentMethod'), PAYMENT_METHOD_NAMES) ?? PaymentMethod.Cash,
    status: tryParseApiEnum(pickField(o, 'status', 'Status'), STATUS_NAMES) ?? InvoicePaymentDisplayStatus.Completed,
    instrumentLabelAr: strNull(o, 'instrumentLabelAr', 'InstrumentLabelAr'),
    instrumentLabelEn: strNull(o, 'instrumentLabelEn', 'InstrumentLabelEn'),
  };
}

export function normalizeRecordInvoicePaymentResult(raw: unknown): RecordInvoicePaymentResultDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  const paymentIds = ((o['invoicePaymentPublicIds'] ?? o['InvoicePaymentPublicIds']) as unknown[]) ?? [];
  const trxIds = ((o['treasuryTransactionPublicIds'] ?? o['TreasuryTransactionPublicIds']) as unknown[]) ?? [];
  return {
    journalEntryPublicId: guid(o, 'journalEntryPublicId', 'JournalEntryPublicId'),
    invoicePaymentPublicIds: paymentIds.map((id) => normalizeGuidString(String(id))),
    treasuryTransactionPublicIds: trxIds.map((id) => normalizeGuidString(String(id))),
    paidAmount: num(o, 'paidAmount', 'PaidAmount'),
    remainingAmount: num(o, 'remainingAmount', 'RemainingAmount'),
    paymentStatus: num(o, 'paymentStatus', 'PaymentStatus'),
    invoiceDocumentNo: str(o, 'invoiceDocumentNo', 'InvoiceDocumentNo'),
  };
}

export function normalizeInvoicePaymentAttachment(raw: unknown): InvoicePaymentAttachmentDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    journalEntryPublicId: guid(o, 'journalEntryPublicId', 'JournalEntryPublicId'),
    fileName: str(o, 'fileName', 'FileName'),
    fileSize: num(o, 'fileSize', 'FileSize'),
    uploadedAt: str(o, 'uploadedAt', 'UploadedAt'),
  };
}
