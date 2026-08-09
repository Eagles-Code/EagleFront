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

export const SalesQuotationDisplayStatus = {
  Pending: 1,
  Expired: 2,
  Draft: 3,
} as const;

export type SalesQuotationDisplayStatusValue =
  (typeof SalesQuotationDisplayStatus)[keyof typeof SalesQuotationDisplayStatus];

export interface SalesQuotationListItemDto {
  publicId: string;
  documentNo: string;
  quotationDate: string;
  validUntil?: string | null;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  customerNameAr: string;
  customerNameEn: string;
  netTotal: number;
  currencyCode: string;
  status: DocumentStatusValue;
  lineCount: number;
}

export interface SalesQuotationLineDto {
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
  convertedQty?: number;
  unitPrice: number;
  lineTotal: number;
  discountAmount: number;
  lineDiscountType?: number | null;
  lineDiscountValue: number;
  taxAmount: number;
  netLineTotal: number;
  taxRateSnapshot?: number | null;
  barcodeSnapshot?: string | null;
}

export interface SalesQuotationAttachmentDto {
  publicId: string;
  salesQuotationPublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export interface SalesQuotationDetailDto {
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
  priceListPublicId?: string | null;
  currencyPublicId: string;
  currencyCode: string;
  exchangeRate: number;
  quotationDate: string;
  validUntil?: string | null;
  status: DocumentStatusValue;
  subTotal: number;
  discountType?: number | null;
  discountValue: number;
  discountAmount: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
  notesAr?: string | null;
  notesEn?: string | null;
  rowVersion?: string | null;
  lines: SalesQuotationLineDto[];
  attachments: SalesQuotationAttachmentDto[];
}

export interface SalesQuotationsSummaryDto {
  totalCount: number;
  pendingCount: number;
  expiredCount: number;
  totalValue: number;
}

export interface SalesQuotationsListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  status?: DocumentStatusValue | null;
  displayStatus?: SalesQuotationDisplayStatusValue | null;
  search?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export type SalesQuotationsSummaryQuery = Omit<
  SalesQuotationsListQuery,
  'pageNumber' | 'pageSize' | 'search'
>;

export interface SalesQuotationLineTaxInput {
  taxRatePublicId: string;
  taxRateSnapshot: number;
  taxAmount: number;
}

export interface SalesQuotationLineInput {
  productPublicId: string;
  productVariantPublicId?: string | null;
  unitPublicId: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  barcodeSnapshot?: string | null;
  lineDiscountType?: number | null;
  lineDiscountValue: number;
  taxes?: SalesQuotationLineTaxInput[] | null;
}

export interface SalesQuotationDraftPayload {
  branchPublicId: string;
  warehousePublicId?: string | null;
  customerPartnerPublicId: string;
  currencyPublicId: string;
  priceListPublicId?: string | null;
  quotationDate: string;
  validUntil?: string | null;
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
  rowVersion?: string | null;
  lines: SalesQuotationLineInput[];
}

export interface SalesQuotationPrintDto {
  publicId: string;
  documentNo: string;
  status: DocumentStatusValue;
  quotationDate: string;
  validUntil?: string | null;
  customerNameAr?: string | null;
  customerNameEn?: string | null;
  currencyCode?: string | null;
  branchNameAr?: string | null;
  branchNameEn?: string | null;
  warehouseNameAr?: string | null;
  warehouseNameEn?: string | null;
  notesAr?: string | null;
  notesEn?: string | null;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
  lines: {
    productCode: string;
    productNameAr: string;
    productNameEn: string;
    qty: number;
    unitPrice: number;
    discountAmount: number;
    taxAmount: number;
    netLineTotal: number;
  }[];
}
