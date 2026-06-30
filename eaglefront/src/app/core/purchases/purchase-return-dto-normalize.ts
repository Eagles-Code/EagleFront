import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import { normalizeDocumentAttachmentBase } from '../document-attachment/document-attachment-normalize.util';
import {
  DocumentStatus,
  PaymentStatus,
  PurchaseSettlementTerms,
  type DocumentStatusValue,
  type PaymentStatusValue,
  type PurchaseSettlementTermsValue,
} from './purchase-invoice.model';
import type {
  PurchaseReturnAttachmentDto,
  PurchaseReturnDetailDto,
  PurchaseReturnJournalPreviewLineDto,
  PurchaseReturnLineDto,
  PurchaseReturnListItemDto,
  PurchaseReturnPostPreviewDto,
  PurchaseReturnPrintDto,
  PurchaseReturnPrintLineDto,
  PurchaseReturnReasonBreakdownDto,
  PurchaseReturnsSummaryDto,
} from './purchase-return.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) return '';
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return null;
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') return defaultValue;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) return defaultValue;
  if (typeof v === 'boolean') return v;
  return String(v).toLowerCase() === 'true';
}

const DOC_STATUS: Record<string, DocumentStatusValue> = {
  Draft: DocumentStatus.Draft,
  PendingApproval: DocumentStatus.PendingApproval,
  Approved: DocumentStatus.Approved,
  Posted: DocumentStatus.Posted,
  Cancelled: DocumentStatus.Cancelled,
  Closed: DocumentStatus.Closed,
  UnderDelivery: DocumentStatus.UnderDelivery,
};

const PAYMENT_STATUS: Record<string, PaymentStatusValue> = {
  Unpaid: PaymentStatus.Unpaid,
  PartiallyPaid: PaymentStatus.PartiallyPaid,
  Paid: PaymentStatus.Paid,
  Refunded: PaymentStatus.Refunded,
  Overpaid: PaymentStatus.Overpaid,
};

const SETTLEMENT_TERMS: Record<string, PurchaseSettlementTermsValue> = {
  Cash: PurchaseSettlementTerms.Cash,
  Credit: PurchaseSettlementTerms.Credit,
};

function normalizeRowVersion(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return btoa(String.fromCharCode(...raw));
  return null;
}

function normalizeLine(raw: unknown): PurchaseReturnLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  const batchPid = strNull(o, 'batchPublicId', 'BatchPublicId');
  const origItemPid = strNull(o, 'originalPurchaseInvoiceItemPublicId', 'OriginalPurchaseInvoiceItemPublicId');
  const receivedQtyRaw = o['receivedQty'] ?? o['ReceivedQty'];
  const returnableQtyRaw = o['returnableQty'] ?? o['ReturnableQty'];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    originalPurchaseInvoiceItemPublicId: origItemPid ? normalizeGuidString(origItemPid) || origItemPid : null,
    productPublicId:
      normalizeGuidString(str(o, 'productPublicId', 'ProductPublicId')) ||
      str(o, 'productPublicId', 'ProductPublicId'),
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    productVariantPublicId: variantPid ? normalizeGuidString(variantPid) || variantPid : null,
    unitPublicId:
      normalizeGuidString(str(o, 'unitPublicId', 'UnitPublicId')) || str(o, 'unitPublicId', 'UnitPublicId'),
    unitNameAr: str(o, 'unitNameAr', 'UnitNameAr'),
    unitNameEn: str(o, 'unitNameEn', 'UnitNameEn'),
    qty: num(o, 'qty', 'Qty', 0),
    unitCost: num(o, 'unitCost', 'UnitCost', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    netLineTotal: num(o, 'netLineTotal', 'NetLineTotal', 0),
    taxRateSnapshot: num(o, 'taxRateSnapshot', 'TaxRateSnapshot', 0) || null,
    batchPublicId: batchPid ? normalizeGuidString(batchPid) || batchPid : null,
    batchNo: strNull(o, 'batchNo', 'BatchNo'),
    receivedQty: receivedQtyRaw != null ? num(o, 'receivedQty', 'ReceivedQty', 0) : null,
    returnableQty: returnableQtyRaw != null ? num(o, 'returnableQty', 'ReturnableQty', 0) : null,
  };
}

export function normalizePurchaseReturnListItem(raw: unknown): PurchaseReturnListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const origInvPid = strNull(o, 'originalPurchaseInvoicePublicId', 'OriginalPurchaseInvoicePublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    returnDate: str(o, 'returnDate', 'ReturnDate'),
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
    originalPurchaseInvoicePublicId: origInvPid ? normalizeGuidString(origInvPid) || origInvPid : null,
    originalPurchaseInvoiceDocumentNo: strNull(
      o,
      'originalPurchaseInvoiceDocumentNo',
      'OriginalPurchaseInvoiceDocumentNo',
    ),
    reasonAr: strNull(o, 'reasonAr', 'ReasonAr'),
    reasonEn: strNull(o, 'reasonEn', 'ReasonEn'),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    refundAmount: num(o, 'refundAmount', 'RefundAmount', 0),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    paymentStatus: parseApiEnum(
      pickField(o, 'paymentStatus', 'PaymentStatus'),
      PAYMENT_STATUS,
      PaymentStatus.Unpaid,
    ),
    settlementTerms: parseApiEnum(
      pickField(o, 'settlementTerms', 'SettlementTerms'),
      SETTLEMENT_TERMS,
      PurchaseSettlementTerms.Credit,
    ),
    lineCount: num(o, 'lineCount', 'LineCount', 0),
  };
}

function normalizeAttachment(raw: unknown): PurchaseReturnAttachmentDto {
  const base = normalizeDocumentAttachmentBase(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const parentId =
    normalizeGuidString(str(o, 'purchaseReturnPublicId', 'PurchaseReturnPublicId')) ||
    str(o, 'purchaseReturnPublicId', 'PurchaseReturnPublicId');
  return { ...base, purchaseReturnPublicId: parentId };
}

export function normalizePurchaseReturnDetail(raw: unknown): PurchaseReturnDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'];
  const attachRaw = (o['attachments'] ?? o['Attachments'] ?? []) as unknown[];
  const origInvPid = strNull(o, 'originalPurchaseInvoicePublicId', 'OriginalPurchaseInvoicePublicId');
  const ccPid = strNull(o, 'costCenterPublicId', 'CostCenterPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    warehousePublicId:
      normalizeGuidString(str(o, 'warehousePublicId', 'WarehousePublicId')) ||
      str(o, 'warehousePublicId', 'WarehousePublicId'),
    warehouseNameAr: str(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: str(o, 'warehouseNameEn', 'WarehouseNameEn'),
    supplierPartnerPublicId:
      normalizeGuidString(str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId')) ||
      str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId'),
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
    originalPurchaseInvoicePublicId: origInvPid ? normalizeGuidString(origInvPid) || origInvPid : null,
    originalPurchaseInvoiceDocumentNo: strNull(
      o,
      'originalPurchaseInvoiceDocumentNo',
      'OriginalPurchaseInvoiceDocumentNo',
    ),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    settlementTerms: parseApiEnum(
      pickField(o, 'settlementTerms', 'SettlementTerms'),
      SETTLEMENT_TERMS,
      PurchaseSettlementTerms.Credit,
    ),
    returnDate: str(o, 'returnDate', 'ReturnDate'),
    reasonAr: strNull(o, 'reasonAr', 'ReasonAr'),
    reasonEn: strNull(o, 'reasonEn', 'ReasonEn'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    paymentStatus: parseApiEnum(
      pickField(o, 'paymentStatus', 'PaymentStatus'),
      PAYMENT_STATUS,
      PaymentStatus.Unpaid,
    ),
    subTotal: num(o, 'subTotal', 'SubTotal', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    refundAmount: num(o, 'refundAmount', 'RefundAmount', 0),
    remainingAmount: num(o, 'remainingAmount', 'RemainingAmount', 0),
    costCenterPublicId: ccPid ? normalizeGuidString(ccPid) || ccPid : null,
    postedAt: strNull(o, 'postedAt', 'PostedAt'),
    rowVersion: normalizeRowVersion(o['rowVersion'] ?? o['RowVersion']),
    lines: Array.isArray(linesRaw) ? linesRaw.map(normalizeLine) : [],
    attachments: attachRaw.map(normalizeAttachment),
  };
}

function normalizeReasonBreakdown(raw: unknown): PurchaseReturnReasonBreakdownDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    reasonKey: str(o, 'reasonKey', 'ReasonKey'),
    reasonAr: strNull(o, 'reasonAr', 'ReasonAr'),
    reasonEn: strNull(o, 'reasonEn', 'ReasonEn'),
    documentCount: num(o, 'documentCount', 'DocumentCount', 0),
    totalNetValue: num(o, 'totalNetValue', 'TotalNetValue', 0),
    percent: num(o, 'percent', 'Percent', 0),
  };
}

export function normalizePurchaseReturnsSummary(raw: unknown): PurchaseReturnsSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const breakdownRaw = o['reasonBreakdown'] ?? o['ReasonBreakdown'];
  const returnPct = o['returnPercentOfPurchases'] ?? o['ReturnPercentOfPurchases'];
  return {
    totalCount: num(o, 'totalCount', 'TotalCount', 0),
    draftCount: num(o, 'draftCount', 'DraftCount', 0),
    postedCount: num(o, 'postedCount', 'PostedCount', 0),
    totalPostedValue: num(o, 'totalPostedValue', 'TotalPostedValue', 0),
    returnPercentOfPurchases:
      returnPct != null ? num(o, 'returnPercentOfPurchases', 'ReturnPercentOfPurchases', 0) : null,
    reasonBreakdown: Array.isArray(breakdownRaw) ? breakdownRaw.map(normalizeReasonBreakdown) : [],
  };
}

export function normalizePagedPurchaseReturnResult(raw: unknown): PagedResult<PurchaseReturnListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', 0);
  const totalPages = num(o, 'totalPages', 'TotalPages', Math.max(1, Math.ceil(totalCount / pageSize)));
  return {
    items: Array.isArray(itemsRaw) ? itemsRaw.map(normalizePurchaseReturnListItem) : [],
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

function normalizeJournalLine(raw: unknown): PurchaseReturnJournalPreviewLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    accountCode: str(o, 'accountCode', 'AccountCode'),
    accountNameAr: str(o, 'accountNameAr', 'AccountNameAr'),
    accountNameEn: str(o, 'accountNameEn', 'AccountNameEn'),
    debit: num(o, 'debit', 'Debit', 0),
    credit: num(o, 'credit', 'Credit', 0),
    isInventorySection: bool(o, 'isInventorySection', 'IsInventorySection'),
  };
}

export function normalizePurchaseReturnPostPreview(raw: unknown): PurchaseReturnPostPreviewDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const journalRaw = o['journalLines'] ?? o['JournalLines'];
  const invRaw = o['inventoryLines'] ?? o['InventoryLines'];
  return {
    isBalanced: bool(o, 'isBalanced', 'IsBalanced'),
    totalDebit: num(o, 'totalDebit', 'TotalDebit', 0),
    totalCredit: num(o, 'totalCredit', 'TotalCredit', 0),
    journalLines: Array.isArray(journalRaw) ? journalRaw.map(normalizeJournalLine) : [],
    inventoryLines: Array.isArray(invRaw) ? invRaw.map(normalizeJournalLine) : [],
    inventoryNoticeAr: strNull(o, 'inventoryNoticeAr', 'InventoryNoticeAr'),
    inventoryNoticeEn: strNull(o, 'inventoryNoticeEn', 'InventoryNoticeEn'),
  };
}

function normalizePrintLine(raw: unknown): PurchaseReturnPrintLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    unitNameAr: strNull(o, 'unitNameAr', 'UnitNameAr'),
    unitNameEn: strNull(o, 'unitNameEn', 'UnitNameEn'),
    qty: num(o, 'qty', 'Qty', 0),
    unitCost: num(o, 'unitCost', 'UnitCost', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    netLineTotal: num(o, 'netLineTotal', 'NetLineTotal', 0),
  };
}

export function normalizePurchaseReturnPrint(raw: unknown): PurchaseReturnPrintDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    returnDate: str(o, 'returnDate', 'ReturnDate'),
    postedAt: strNull(o, 'postedAt', 'PostedAt'),
    originalInvoiceDocumentNo: strNull(o, 'originalInvoiceDocumentNo', 'OriginalInvoiceDocumentNo'),
    supplierCode: strNull(o, 'supplierCode', 'SupplierCode'),
    supplierNameAr: strNull(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: strNull(o, 'supplierNameEn', 'SupplierNameEn'),
    currencyCode: strNull(o, 'currencyCode', 'CurrencyCode'),
    branchNameAr: strNull(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: strNull(o, 'branchNameEn', 'BranchNameEn'),
    warehouseNameAr: strNull(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: strNull(o, 'warehouseNameEn', 'WarehouseNameEn'),
    reasonAr: strNull(o, 'reasonAr', 'ReasonAr'),
    reasonEn: strNull(o, 'reasonEn', 'ReasonEn'),
    subTotal: num(o, 'subTotal', 'SubTotal', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    refundAmount: num(o, 'refundAmount', 'RefundAmount', 0),
    remainingAmount: num(o, 'remainingAmount', 'RemainingAmount', 0),
    lines: Array.isArray(linesRaw) ? linesRaw.map(normalizePrintLine) : [],
  };
}
