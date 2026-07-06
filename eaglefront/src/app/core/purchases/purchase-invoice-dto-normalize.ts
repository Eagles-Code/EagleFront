import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import { normalizeDocumentAttachmentBase } from '../document-attachment/document-attachment-normalize.util';
import type {
  DocumentStatusValue,
  PaymentStatusValue,
  LandedCostAllocationMethodValue,
  PurchaseExtraCostTypeValue,
  PurchaseInvoiceAttachmentDto,
  PurchaseInvoiceDetailDto,
  PurchaseInvoiceExtraCostDto,
  PurchaseInvoiceLineDto,
  PurchaseInvoiceListItemDto,
  PurchaseInvoicesSummaryDto,
  PurchaseSettlementTermsValue,
} from './purchase-invoice.model';
import {
  DocumentStatus,
  LandedCostAllocationMethod,
  PaymentStatus,
  PurchaseSettlementTerms,
} from './purchase-invoice.model';
import { normalizeBudgetSummary } from './purchase-request-dto-normalize';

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

function normalizeLine(raw: unknown): PurchaseInvoiceLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  const batchPid = strNull(o, 'batchPublicId', 'BatchPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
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
    receivedQty: num(o, 'receivedQty', 'ReceivedQty', num(o, 'qty', 'Qty', 0)),
    returnedQty: num(o, 'returnedQty', 'ReturnedQty', 0),
    returnableQty: (() => {
      if (o['returnableQty'] ?? o['ReturnableQty'] != null) {
        return num(o, 'returnableQty', 'ReturnableQty', 0);
      }
      const received = num(o, 'receivedQty', 'ReceivedQty', num(o, 'qty', 'Qty', 0));
      const returned = num(o, 'returnedQty', 'ReturnedQty', 0);
      return Math.max(0, received - returned);
    })(),
    unitCost: num(o, 'unitCost', 'UnitCost', 0),
    lineTotal: num(o, 'lineTotal', 'LineTotal', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    netLineTotal: num(o, 'netLineTotal', 'NetLineTotal', 0),
    taxRateSnapshot: num(o, 'taxRateSnapshot', 'TaxRateSnapshot', 0) || null,
    batchPublicId: batchPid ? normalizeGuidString(batchPid) || batchPid : null,
    batchNo: strNull(o, 'batchNo', 'BatchNo'),
    productionDate: strNull(o, 'productionDate', 'ProductionDate'),
    expiryDate: strNull(o, 'expiryDate', 'ExpiryDate'),
    serialNo: strNull(o, 'serialNo', 'SerialNo'),
    allocatedLandedCost: num(o, 'allocatedLandedCost', 'AllocatedLandedCost', 0),
  };
}

function normalizeExtraCost(raw: unknown): PurchaseInvoiceExtraCostDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const accPid = strNull(o, 'expenseAccountPublicId', 'ExpenseAccountPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    costType: num(o, 'costType', 'CostType', 5) as PurchaseExtraCostTypeValue,
    amount: num(o, 'amount', 'Amount', 0),
    isCapitalizable: Boolean(o['isCapitalizable'] ?? o['IsCapitalizable'] ?? true),
    expenseAccountPublicId: accPid ? normalizeGuidString(accPid) || accPid : null,
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    sortOrder: num(o, 'sortOrder', 'SortOrder', 0),
  };
}

export function normalizePurchaseInvoiceListItem(raw: unknown): PurchaseInvoiceListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    supplierInvoiceNo: strNull(o, 'supplierInvoiceNo', 'SupplierInvoiceNo'),
    invoiceDate: str(o, 'invoiceDate', 'InvoiceDate'),
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    paidAmount: num(o, 'paidAmount', 'PaidAmount', 0),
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

function normalizeAttachment(raw: unknown): PurchaseInvoiceAttachmentDto {
  const base = normalizeDocumentAttachmentBase(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const parentId =
    normalizeGuidString(str(o, 'purchaseInvoicePublicId', 'PurchaseInvoicePublicId')) ||
    str(o, 'purchaseInvoicePublicId', 'PurchaseInvoicePublicId');
  return { ...base, purchaseInvoicePublicId: parentId };
}

export function normalizePurchaseInvoiceDetail(raw: unknown): PurchaseInvoiceDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  const extrasRaw = (o['extraCosts'] ?? o['ExtraCosts'] ?? []) as unknown[];
  const attachRaw = (o['attachments'] ?? o['Attachments'] ?? []) as unknown[];
  const rv = o['rowVersion'] ?? o['RowVersion'];
  let rowVersion: string | null = null;
  if (typeof rv === 'string') rowVersion = rv;
  else if (rv instanceof ArrayBuffer) rowVersion = btoa(String.fromCharCode(...new Uint8Array(rv)));

  const supPid = str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId');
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
    supplierPartnerPublicId: normalizeGuidString(supPid) || supPid,
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
    currencyPublicId:
      normalizeGuidString(str(o, 'currencyPublicId', 'CurrencyPublicId')) ||
      str(o, 'currencyPublicId', 'CurrencyPublicId'),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    exchangeRate: num(o, 'exchangeRate', 'ExchangeRate', 1),
    settlementTerms: parseApiEnum(
      pickField(o, 'settlementTerms', 'SettlementTerms'),
      SETTLEMENT_TERMS,
      PurchaseSettlementTerms.Credit,
    ),
    invoiceDate: str(o, 'invoiceDate', 'InvoiceDate'),
    dueDate: strNull(o, 'dueDate', 'DueDate'),
    supplierInvoiceNo: strNull(o, 'supplierInvoiceNo', 'SupplierInvoiceNo'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    paymentStatus: parseApiEnum(
      pickField(o, 'paymentStatus', 'PaymentStatus'),
      PAYMENT_STATUS,
      PaymentStatus.Unpaid,
    ),
    subTotal: num(o, 'subTotal', 'SubTotal', 0),
    discountType: num(o, 'discountType', 'DiscountType', 0) || null,
    discountValue: num(o, 'discountValue', 'DiscountValue', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    extraAmount: num(o, 'extraAmount', 'ExtraAmount', 0),
    landedCostAllocationMethod: (num(
      o,
      'landedCostAllocationMethod',
      'LandedCostAllocationMethod',
      LandedCostAllocationMethod.ByCost,
    ) || LandedCostAllocationMethod.ByCost) as LandedCostAllocationMethodValue,
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    paidAmount: num(o, 'paidAmount', 'PaidAmount', 0),
    remainingAmount: num(o, 'remainingAmount', 'RemainingAmount', 0),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    costCenterPublicId: ccPid ? normalizeGuidString(ccPid) || ccPid : null,
    budgetContext: normalizeBudgetSummary(o['budgetContext'] ?? o['BudgetContext']),
    purchaseOrderPublicId: strNull(o, 'purchaseOrderPublicId', 'PurchaseOrderPublicId'),
    purchaseOrderDocumentNo: strNull(o, 'purchaseOrderDocumentNo', 'PurchaseOrderDocumentNo'),
    goodsReceiptPublicId: strNull(o, 'goodsReceiptPublicId', 'GoodsReceiptPublicId'),
    goodsReceiptDocumentNo: strNull(o, 'goodsReceiptDocumentNo', 'GoodsReceiptDocumentNo'),
    postedAt: strNull(o, 'postedAt', 'PostedAt'),
    rowVersion,
    lines: linesRaw.map(normalizeLine),
    extraCosts: extrasRaw.map(normalizeExtraCost),
    attachments: attachRaw.map(normalizeAttachment),
  };
}

export function normalizePurchaseInvoicesSummary(raw: unknown): PurchaseInvoicesSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalInvoices: num(o, 'totalInvoices', 'TotalInvoices', 0),
    unpaidCount: num(o, 'unpaidCount', 'UnpaidCount', 0),
    totalNetAmount: num(o, 'totalNetAmount', 'TotalNetAmount', 0),
    averageInvoiceValue: num(o, 'averageInvoiceValue', 'AverageInvoiceValue', 0),
  };
}

export function normalizePagedPurchaseInvoiceResult(raw: unknown): PagedResult<PurchaseInvoiceListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = (o['items'] ?? o['Items'] ?? []) as unknown[];
  return {
    items: itemsRaw.map(normalizePurchaseInvoiceListItem),
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize: num(o, 'pageSize', 'PageSize', 10),
    totalCount: num(o, 'totalCount', 'TotalCount', 0),
    totalPages: num(o, 'totalPages', 'TotalPages', 0),
  };
}
