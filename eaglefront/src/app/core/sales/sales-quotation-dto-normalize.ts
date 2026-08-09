import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type {
  DocumentStatusValue,
  SalesQuotationAttachmentDto,
  SalesQuotationDetailDto,
  SalesQuotationLineDto,
  SalesQuotationListItemDto,
  SalesQuotationPrintDto,
  SalesQuotationsSummaryDto,
} from './sales-quotation.model';
import { DocumentStatus } from './sales-quotation.model';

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

function normalizeLine(raw: unknown): SalesQuotationLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const variantPid = strNull(o, 'productVariantPublicId', 'ProductVariantPublicId');
  const lineDiscountTypeRaw = o['lineDiscountType'] ?? o['LineDiscountType'];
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
    convertedQty: num(o, 'convertedQty', 'ConvertedQty', 0),
    unitPrice: num(o, 'unitPrice', 'UnitPrice', 0),
    lineTotal: num(o, 'lineTotal', 'LineTotal', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    lineDiscountType:
      lineDiscountTypeRaw === null || lineDiscountTypeRaw === undefined
        ? null
        : num(o, 'lineDiscountType', 'LineDiscountType', 0),
    lineDiscountValue: num(o, 'lineDiscountValue', 'LineDiscountValue', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    netLineTotal: num(o, 'netLineTotal', 'NetLineTotal', 0),
    taxRateSnapshot: num(o, 'taxRateSnapshot', 'TaxRateSnapshot', 0) || null,
    barcodeSnapshot: strNull(o, 'barcodeSnapshot', 'BarcodeSnapshot'),
  };
}

function normalizeAttachment(raw: unknown): SalesQuotationAttachmentDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    salesQuotationPublicId:
      normalizeGuidString(str(o, 'salesQuotationPublicId', 'SalesQuotationPublicId')) ||
      str(o, 'salesQuotationPublicId', 'SalesQuotationPublicId'),
    fileName: str(o, 'fileName', 'FileName'),
    filePath: str(o, 'filePath', 'FilePath'),
    fileSize: num(o, 'fileSize', 'FileSize', 0),
    uploadedAt: str(o, 'uploadedAt', 'UploadedAt'),
  };
}

export function normalizeSalesQuotationListItem(raw: unknown): SalesQuotationListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    quotationDate: str(o, 'quotationDate', 'QuotationDate'),
    validUntil: strNull(o, 'validUntil', 'ValidUntil'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    customerNameAr: str(o, 'customerNameAr', 'CustomerNameAr'),
    customerNameEn: str(o, 'customerNameEn', 'CustomerNameEn'),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    lineCount: num(o, 'lineCount', 'LineCount', 0),
  };
}

export function normalizeSalesQuotationDetail(raw: unknown): SalesQuotationDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  const attachRaw = (o['attachments'] ?? o['Attachments'] ?? []) as unknown[];
  const rv = o['rowVersion'] ?? o['RowVersion'];
  let rowVersion: string | null = null;
  if (typeof rv === 'string') rowVersion = rv;
  else if (rv instanceof ArrayBuffer) rowVersion = btoa(String.fromCharCode(...new Uint8Array(rv)));

  const customerPid = str(o, 'customerPartnerPublicId', 'CustomerPartnerPublicId');
  const plPid = strNull(o, 'priceListPublicId', 'PriceListPublicId');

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
    customerPartnerPublicId: normalizeGuidString(customerPid) || customerPid,
    customerNameAr: str(o, 'customerNameAr', 'CustomerNameAr'),
    customerNameEn: str(o, 'customerNameEn', 'CustomerNameEn'),
    priceListPublicId: plPid ? normalizeGuidString(plPid) || plPid : null,
    currencyPublicId:
      normalizeGuidString(str(o, 'currencyPublicId', 'CurrencyPublicId')) ||
      str(o, 'currencyPublicId', 'CurrencyPublicId'),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    exchangeRate: num(o, 'exchangeRate', 'ExchangeRate', 1),
    quotationDate: str(o, 'quotationDate', 'QuotationDate'),
    validUntil: strNull(o, 'validUntil', 'ValidUntil'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    subTotal: num(o, 'subTotal', 'SubTotal', 0),
    discountType: num(o, 'discountType', 'DiscountType', 0) || null,
    discountValue: num(o, 'discountValue', 'DiscountValue', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    extraAmount: num(o, 'extraAmount', 'ExtraAmount', 0),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    rowVersion,
    lines: linesRaw.map(normalizeLine),
    attachments: attachRaw.map(normalizeAttachment),
  };
}

export function normalizePagedSalesQuotationResult(raw: unknown): PagedResult<SalesQuotationListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = (o['items'] ?? o['Items'] ?? []) as unknown[];
  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', 0);
  const totalPagesRaw = num(o, 'totalPages', 'TotalPages', 0);
  const totalPages =
    totalPagesRaw > 0 ? totalPagesRaw : pageSize > 0 ? Math.ceil(totalCount / pageSize) : 0;
  return {
    items: itemsRaw.map(normalizeSalesQuotationListItem),
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizeSalesQuotationsSummary(raw: unknown): SalesQuotationsSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalCount: num(o, 'totalCount', 'TotalCount', 0),
    pendingCount: num(o, 'pendingCount', 'PendingCount', 0),
    expiredCount: num(o, 'expiredCount', 'ExpiredCount', 0),
    totalValue: num(o, 'totalValue', 'TotalValue', 0),
  };
}

export function normalizeSalesQuotationPrint(raw: unknown): SalesQuotationPrintDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = (o['lines'] ?? o['Lines'] ?? []) as unknown[];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    status: parseApiEnum(pickField(o, 'status', 'Status'), DOC_STATUS, DocumentStatus.Draft),
    quotationDate: str(o, 'quotationDate', 'QuotationDate'),
    validUntil: strNull(o, 'validUntil', 'ValidUntil'),
    customerNameAr: strNull(o, 'customerNameAr', 'CustomerNameAr'),
    customerNameEn: strNull(o, 'customerNameEn', 'CustomerNameEn'),
    currencyCode: strNull(o, 'currencyCode', 'CurrencyCode'),
    branchNameAr: strNull(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: strNull(o, 'branchNameEn', 'BranchNameEn'),
    warehouseNameAr: strNull(o, 'warehouseNameAr', 'WarehouseNameAr'),
    warehouseNameEn: strNull(o, 'warehouseNameEn', 'WarehouseNameEn'),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    subTotal: num(o, 'subTotal', 'SubTotal', 0),
    discountAmount: num(o, 'discountAmount', 'DiscountAmount', 0),
    taxAmount: num(o, 'taxAmount', 'TaxAmount', 0),
    extraAmount: num(o, 'extraAmount', 'ExtraAmount', 0),
    netTotal: num(o, 'netTotal', 'NetTotal', 0),
    lines: linesRaw.map((line) => {
      const l = (line && typeof line === 'object' ? line : {}) as Record<string, unknown>;
      return {
        productCode: str(l, 'productCode', 'ProductCode'),
        productNameAr: str(l, 'productNameAr', 'ProductNameAr'),
        productNameEn: str(l, 'productNameEn', 'ProductNameEn'),
        qty: num(l, 'qty', 'Qty', 0),
        unitPrice: num(l, 'unitPrice', 'UnitPrice', 0),
        discountAmount: num(l, 'discountAmount', 'DiscountAmount', 0),
        taxAmount: num(l, 'taxAmount', 'TaxAmount', 0),
        netLineTotal: num(l, 'netLineTotal', 'NetLineTotal', 0),
      };
    }),
  };
}
