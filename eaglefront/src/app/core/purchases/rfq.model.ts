export const RfqStatus = {
  Draft: 1,
  Sent: 2,
  ResponsesReceived: 3,
  Compared: 4,
  Approved: 5,
  Cancelled: 6,
  Converted: 7,
} as const;

export type RfqStatusValue = (typeof RfqStatus)[keyof typeof RfqStatus];

export interface RfqsListQuery {
  pageNumber: number;
  pageSize: number;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface RfqListItemDto {
  publicId: string;
  documentNo: string;
  rfqDate: string;
  status: RfqStatusValue;
  purchaseRequestDocumentNo?: string | null;
  supplierCount: number;
  itemCount: number;
  winnerSupplierNameAr?: string | null;
  winnerSupplierNameEn?: string | null;
}

export interface RfqItemDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  qty: number;
}

export interface RfqSupplierDto {
  publicId: string;
  supplierPartnerPublicId: string;
  supplierNameAr: string;
  supplierNameEn: string;
}

export interface SupplierQuotationLineDto {
  publicId: string;
  rfqItemPublicId: string;
  unitPrice: number;
  discountAmount: number;
  taxAmount: number;
  lineTotal: number;
  netLineTotal: number;
}

export interface SupplierQuotationDto {
  publicId: string;
  supplierPartnerPublicId: string;
  supplierNameAr: string;
  supplierNameEn: string;
  responseDate: string;
  deliveryDate?: string | null;
  leadTimeDays?: number | null;
  paymentTerms?: string | null;
  rankingScore: number;
  isRecommended: boolean;
  isWinner: boolean;
  totalNet: number;
  lines: SupplierQuotationLineDto[];
}

export interface RfqDetailDto {
  publicId: string;
  documentNo: string;
  branchPublicId: string;
  purchaseRequestPublicId?: string | null;
  purchaseRequestDocumentNo?: string | null;
  status: RfqStatusValue;
  rfqDate: string;
  responseDeadline?: string | null;
  notesAr?: string | null;
  notesEn?: string | null;
  winnerSupplierQuotationPublicId?: string | null;
  convertedPurchaseOrderPublicId?: string | null;
  items: RfqItemDto[];
  suppliers: RfqSupplierDto[];
  quotations: SupplierQuotationDto[];
}
