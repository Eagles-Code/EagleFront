import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import { normalizeDocumentAttachmentBase } from '../document-attachment/document-attachment-normalize.util';
import type {
  ApprovalStatusValue,
  DocumentStatusValue,
  PaymentStatusValue,
  SalesInvoiceDetailDto,
  SalesInvoiceAttachmentDto,
  SalesInvoiceLineDto,
  SalesInvoiceListItemDto,
  SalesInvoicePrintDto,
  SalesInvoicePrintLineDto,
  SalesInvoicesSummaryDto,
} from './sales-invoice.model';
import { ApprovalStatus, DocumentStatus, PaymentStatus } from './sales-invoice.model';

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

const APPROVAL_STATUS: Record<string, ApprovalStatusValue> = {
  NotRequired: ApprovalStatus.NotRequired,
  Pending: ApprovalStatus.Pending,
  Approved: ApprovalStatus.Approved,
  Rejected: ApprovalStatus.Rejected,
};

function normalizeSerialNumbers(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((s) => String(s).trim()).filter(Boolean);
}

function normalizeLine(raw: unknown): SalesInvoiceLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  const batchPid = strNull(o, 'batchPublicId', 'BatchPublicId');
  const serialsRaw = o['serialNumbers'] ?? o['SerialNumbers'];
  const serialNumbers = Array.isArray(serialsRaw)
    ? serialsRaw.map((s) => String(s)).filter(Boolean)
    : undefined;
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
    deliveredQty: num(o, 'deliveredQty', 'DeliveredQty', 0) || undefined,
    returnedQty: num(o, 'returnedQty', 'ReturnedQty', 0) || undefined,
    returnableQty: (() => {
      if (o['returnableQty'] ?? o['ReturnableQty'] != null) {
        return num(o, 'returnableQty', 'ReturnableQty', 0);
      }
      const delivered = num(o, 'deliveredQty', 'DeliveredQty', num(o, 'qty', 'Qty', 0));
      const returned = num(o, 'returnedQty', 'ReturnedQty', 0);
      return Math.max(0, delivered - returned);
    })(),
    unitPrice: num(o, 'unitPrice', 'UnitPrice', 0),
    lineTotal: num(o, 'lineTotal', 'LineTotal', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    netLineTotal: num(o, 'netLineTotal', 'NetLineTotal', 0),
    taxRateSnapshot: num(o, 'taxRateSnapshot', 'TaxRateSnapshot', 0) || null,
    batchPublicId: batchPid ? normalizeGuidString(batchPid) || batchPid : null,
    batchNo: strNull(o, 'batchNo', 'BatchNo'),
    serialNumbers,
  };
}

export function normalizeSalesInvoiceListItem(raw: unknown): SalesInvoiceListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    invoiceDate: str(o, 'invoiceDate', 'InvoiceDate'),
    customerNameAr: str(o, 'customerNameAr', 'CustomerNameAr'),
    customerNameEn: str(o, 'customerNameEn', 'CustomerNameEn'),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    paidAmount: num(o, 'paidAmount', 'PaidAmount', 0),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    paymentStatus: parseApiEnum(
      pickField(o, 'paymentStatus', 'PaymentStatus'),
      PAYMENT_STATUS,
      PaymentStatus.Unpaid,
    ),
    isDelivery: bool(o, 'isDelivery', 'IsDelivery'),
    lineCount: num(o, 'lineCount', 'LineCount', 0),
  };
}

function normalizeAttachment(raw: unknown): SalesInvoiceAttachmentDto {
  const base = normalizeDocumentAttachmentBase(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const parentId =
    normalizeGuidString(str(o, 'salesInvoicePublicId', 'SalesInvoicePublicId')) ||
    str(o, 'salesInvoicePublicId', 'SalesInvoicePublicId');
  return { ...base, salesInvoicePublicId: parentId };
}

export function normalizeSalesInvoiceDetail(raw: unknown): SalesInvoiceDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'];
  const attachRaw = (o['attachments'] ?? o['Attachments'] ?? []) as unknown[];
  const driverPid = strNull(o, 'deliveryDriverEmployeePublicId', 'DeliveryDriverEmployeePublicId');
  const costCenterPid = strNull(o, 'costCenterPublicId', 'CostCenterPublicId');
  const rowVersionRaw = o['rowVersion'] ?? o['RowVersion'];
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
    customerPartnerPublicId:
      normalizeGuidString(str(o, 'customerPartnerPublicId', 'CustomerPartnerPublicId')) ||
      str(o, 'customerPartnerPublicId', 'CustomerPartnerPublicId'),
    customerNameAr: str(o, 'customerNameAr', 'CustomerNameAr'),
    customerNameEn: str(o, 'customerNameEn', 'CustomerNameEn'),
    currencyPublicId:
      normalizeGuidString(str(o, 'currencyPublicId', 'CurrencyPublicId')) ||
      str(o, 'currencyPublicId', 'CurrencyPublicId'),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    costCenterPublicId: costCenterPid ? normalizeGuidString(costCenterPid) || costCenterPid : null,
    exchangeRate: num(o, 'exchangeRate', 'ExchangeRate', 1),
    invoiceDate: str(o, 'invoiceDate', 'InvoiceDate'),
    dueDate: strNull(o, 'dueDate', 'DueDate'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    paymentStatus: parseApiEnum(
      pickField(o, 'paymentStatus', 'PaymentStatus'),
      PAYMENT_STATUS,
      PaymentStatus.Unpaid,
    ),
    isDelivery: bool(o, 'isDelivery', 'IsDelivery'),
    deliveryDriverEmployeePublicId: driverPid ? normalizeGuidString(driverPid) || driverPid : null,
    subTotal: num(o, 'subTotal', 'SubTotal', 0),
    discountType: num(o, 'discountType', 'DiscountType', 0) || null,
    discountValue: num(o, 'discountValue', 'DiscountValue', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    extraAmount: num(o, 'extraAmount', 'ExtraAmount', 0),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    paidAmount: num(o, 'paidAmount', 'PaidAmount', 0),
    remainingAmount: num(o, 'remainingAmount', 'RemainingAmount', 0),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    postedAt: strNull(o, 'postedAt', 'PostedAt'),
    rowVersion: rowVersionRaw != null ? String(rowVersionRaw) : null,
    lines: Array.isArray(linesRaw) ? linesRaw.map(normalizeLine) : [],
    attachments: attachRaw.map(normalizeAttachment),
  };
}

export function normalizeSalesInvoicesSummary(raw: unknown): SalesInvoicesSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalInvoices: num(o, 'totalInvoices', 'TotalInvoices', 0),
    invoicesToday: num(o, 'invoicesToday', 'InvoicesToday', 0),
    collectedAmount: num(o, 'collectedAmount', 'CollectedAmount', 0),
    dueAmount: num(o, 'dueAmount', 'DueAmount', 0),
    monthlySales: num(o, 'monthlySales', 'MonthlySales', 0),
    monthlyGrowthPercent: num(o, 'monthlyGrowthPercent', 'MonthlyGrowthPercent', 0),
  };
}

export function normalizeSalesInvoicePrint(raw: unknown): SalesInvoicePrintDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    approvalStatus: parseApiEnum(
      pickField(o, 'approvalStatus', 'ApprovalStatus'),
      APPROVAL_STATUS,
      ApprovalStatus.NotRequired,
    ),
    paymentStatus: parseApiEnum(
      pickField(o, 'paymentStatus', 'PaymentStatus'),
      PAYMENT_STATUS,
      PaymentStatus.Unpaid,
    ),
    invoiceDate: str(o, 'invoiceDate', 'InvoiceDate'),
    dueDate: strNull(o, 'dueDate', 'DueDate'),
    createdAt: strNull(o, 'createdAt', 'CreatedAt'),
    createdByNameAr: strNull(o, 'createdByNameAr', 'CreatedByNameAr'),
    createdByNameEn: strNull(o, 'createdByNameEn', 'CreatedByNameEn'),
    layout: strNull(o, 'layout', 'Layout'),
    customerCode: strNull(o, 'customerCode', 'CustomerCode'),
    customerNameAr: strNull(o, 'customerNameAr', 'CustomerNameAr'),
    customerNameEn: strNull(o, 'customerNameEn', 'CustomerNameEn'),
    currencyCode: strNull(o, 'currencyCode', 'CurrencyCode'),
    branchNameAr: strNull(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: strNull(o, 'branchNameEn', 'BranchNameEn'),
    warehouseNameAr: strNull(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: strNull(o, 'warehouseNameEn', 'WarehouseNameEn'),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    exchangeRate: num(o, 'exchangeRate', 'ExchangeRate', 1),
    subTotal: num(o, 'subTotal', 'SubTotal', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    extraAmount: num(o, 'extraAmount', 'ExtraAmount', 0),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    paidAmount: num(o, 'paidAmount', 'PaidAmount', 0),
    remainingAmount: num(o, 'remainingAmount', 'RemainingAmount', 0),
    lines: linesRaw.map((line) => {
      const l = (line && typeof line === 'object' ? line : {}) as Record<string, unknown>;
      return {
        productCode: str(l, 'productCode', 'ProductCode'),
        productNameAr: str(l, 'productNameAr', 'ProductNameAr'),
        productNameEn: str(l, 'productNameEn', 'ProductNameEn'),
        unitNameAr: strNull(l, 'unitNameAr', 'UnitNameAr'),
        unitNameEn: strNull(l, 'unitNameEn', 'UnitNameEn'),
        qty: num(l, 'qty', 'Qty', 0),
        unitPrice: num(l, 'unitPrice', 'UnitPrice', 0),
        discountAmount: num(l, 'discountAmount', 'DiscountAmount', 0),
        taxAmount: num(l, 'taxAmount', 'TaxAmount', 0),
        netLineTotal: num(l, 'netLineTotal', 'NetLineTotal', 0),
        serialNumbers: normalizeSerialNumbers(l['serialNumbers'] ?? l['SerialNumbers']),
      } satisfies SalesInvoicePrintLineDto;
    }),
    html: strNull(o, 'html', 'Html'),
  };
}

export function normalizePagedSalesInvoiceResult(raw: unknown): PagedResult<SalesInvoiceListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'] ?? [];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeSalesInvoiceListItem) : [];
  const pageSize = num(o, 'pageSize', 'PageSize', items.length || 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  const totalPagesRaw = num(o, 'totalPages', 'TotalPages', 0);
  const totalPages =
    totalPagesRaw > 0 ? totalPagesRaw : pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0;
  return {
    items,
    totalCount,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalPages,
  };
}
