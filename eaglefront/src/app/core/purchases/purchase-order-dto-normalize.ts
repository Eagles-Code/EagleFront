import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  DocumentStatusValue,
  PurchaseOrderAttachmentDto,
  PurchaseOrderDetailDto,
  PurchaseOrderLineDto,
  PurchaseOrderListItemDto,
  PurchaseOrdersSummaryDto,
} from './purchase-order.model';
import { DocumentStatus } from './purchase-order.model';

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

function normalizeLine(raw: unknown): PurchaseOrderLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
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
    receivedQty: num(o, 'receivedQty', 'ReceivedQty', 0),
    invoicedQty: num(o, 'invoicedQty', 'InvoicedQty', 0),
    closedQty: num(o, 'closedQty', 'ClosedQty', 0),
    remainingToReceive: num(o, 'remainingToReceive', 'RemainingToReceive', 0),
    remainingToInvoice: num(o, 'remainingToInvoice', 'RemainingToInvoice', 0),
    unitCost: num(o, 'unitCost', 'UnitCost', 0),
    lineTotal: num(o, 'lineTotal', 'LineTotal', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    netLineTotal: num(o, 'netLineTotal', 'NetLineTotal', 0),
  };
}

function normalizeAttachment(raw: unknown): PurchaseOrderAttachmentDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    purchaseOrderPublicId:
      normalizeGuidString(str(o, 'purchaseOrderPublicId', 'PurchaseOrderPublicId')) ||
      str(o, 'purchaseOrderPublicId', 'PurchaseOrderPublicId'),
    fileName: str(o, 'fileName', 'FileName'),
    filePath: str(o, 'filePath', 'FilePath'),
    fileSize: num(o, 'fileSize', 'FileSize', 0),
    uploadedAt: str(o, 'uploadedAt', 'UploadedAt'),
  };
}

export function normalizePurchaseOrderListItem(raw: unknown): PurchaseOrderListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const supPid = str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId');
  const prPid = strNull(o, 'purchaseRequestPublicId', 'PurchaseRequestPublicId');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    orderDate: str(o, 'orderDate', 'OrderDate'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    supplierPartnerPublicId: normalizeGuidString(supPid) || supPid,
    supplierNameAr: str(o, 'supplierNameAr', 'SupplierNameAr'),
    supplierNameEn: str(o, 'supplierNameEn', 'SupplierNameEn'),
    expectedDeliveryDate: strNull(o, 'expectedDeliveryDate', 'ExpectedDeliveryDate'),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    lineCount: num(o, 'lineCount', 'LineCount', 0),
    purchaseRequestPublicId: prPid ? normalizeGuidString(prPid) || prPid : null,
    purchaseRequestDocumentNo: strNull(o, 'purchaseRequestDocumentNo', 'PurchaseRequestDocumentNo'),
  };
}

export function normalizePurchaseOrderDetail(raw: unknown): PurchaseOrderDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  const attachRaw = (o['attachments'] ?? o['Attachments'] ?? []) as unknown[];
  const rv = o['rowVersion'] ?? o['RowVersion'];
  let rowVersion: string | null = null;
  if (typeof rv === 'string') rowVersion = rv;
  else if (rv instanceof ArrayBuffer) rowVersion = btoa(String.fromCharCode(...new Uint8Array(rv)));

  const supPid = str(o, 'supplierPartnerPublicId', 'SupplierPartnerPublicId');
  const prPid = strNull(o, 'purchaseRequestPublicId', 'PurchaseRequestPublicId');
  const ccPid = strNull(o, 'costCenterPublicId', 'CostCenterPublicId');

  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    purchaseRequestPublicId: prPid ? normalizeGuidString(prPid) || prPid : null,
    purchaseRequestDocumentNo: strNull(o, 'purchaseRequestDocumentNo', 'PurchaseRequestDocumentNo'),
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
    orderDate: str(o, 'orderDate', 'OrderDate'),
    expectedDeliveryDate: strNull(o, 'expectedDeliveryDate', 'ExpectedDeliveryDate'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    subTotal: num(o, 'subTotal', 'SubTotal', 0),
    discountType: num(o, 'discountType', 'DiscountType', 0) || null,
    discountValue: num(o, 'discountValue', 'DiscountValue', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    extraAmount: num(o, 'extraAmount', 'ExtraAmount', 0),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    orderedQty: num(o, 'orderedQty', 'OrderedQty', 0),
    receivedQty: num(o, 'receivedQty', 'ReceivedQty', 0),
    invoicedQty: num(o, 'invoicedQty', 'InvoicedQty', 0),
    remainingToReceive: num(o, 'remainingToReceive', 'RemainingToReceive', 0),
    remainingToInvoice: num(o, 'remainingToInvoice', 'RemainingToInvoice', 0),
    progressPercent: num(o, 'progressPercent', 'ProgressPercent', 0),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    costCenterPublicId: ccPid ? normalizeGuidString(ccPid) || ccPid : null,
    rowVersion,
    lines: linesRaw.map(normalizeLine),
    attachments: attachRaw.map(normalizeAttachment),
  };
}

export function normalizePagedPurchaseOrderResult(raw: unknown): PagedResult<PurchaseOrderListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = (o['items'] ?? o['Items'] ?? []) as unknown[];
  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', 0);
  const totalPagesRaw = num(o, 'totalPages', 'TotalPages', 0);
  const totalPages =
    totalPagesRaw > 0 ? totalPagesRaw : pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0;
  return {
    items: itemsRaw.map(normalizePurchaseOrderListItem),
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizePurchaseOrdersSummary(raw: unknown): PurchaseOrdersSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalOrders: num(o, 'totalOrders', 'TotalOrders', 0),
    pendingPostingCount: num(o, 'pendingPostingCount', 'PendingPostingCount', 0),
    underDeliveryCount: num(o, 'underDeliveryCount', 'UnderDeliveryCount', 0),
    cancelledCount: num(o, 'cancelledCount', 'CancelledCount', 0),
  };
}
