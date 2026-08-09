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

export const SalesSettlementTerms = {
  Cash: 1,
  Credit: 2,
} as const;

export type SalesSettlementTermsValue =
  (typeof SalesSettlementTerms)[keyof typeof SalesSettlementTerms];

export const SalesInvoicePaymentMethod = {
  Cash: 1,
  Card: 3,
  Wallet: 4,
  Cheque: 5,
  Instapay: 6,
} as const;

export type SalesInvoicePaymentMethodValue =
  (typeof SalesInvoicePaymentMethod)[keyof typeof SalesInvoicePaymentMethod];

export const SalesPrintBehavior = {
  Direct: 'direct',
  Preview: 'preview',
  None: 'none',
} as const;

export type SalesPrintBehaviorValue = (typeof SalesPrintBehavior)[keyof typeof SalesPrintBehavior];

export const SALES_PRINT_BEHAVIOR_OPTIONS = [
  { value: SalesPrintBehavior.Direct, labelKey: 'salesSettings.behaviorDirect', icon: 'print' },
  { value: SalesPrintBehavior.Preview, labelKey: 'salesSettings.behaviorPreview', icon: 'visibility' },
  { value: SalesPrintBehavior.None, labelKey: 'salesSettings.behaviorNone', icon: 'print_disabled' },
] as const;

export const SalesPrinterType = {
  A4: 'a4',
  Thermal: 'thermal',
} as const;

export type SalesPrinterTypeValue = (typeof SalesPrinterType)[keyof typeof SalesPrinterType];

export const ApprovalStatus = {
  NotRequired: 1,
  Pending: 2,
  Approved: 3,
  Rejected: 4,
} as const;

export type ApprovalStatusValue = (typeof ApprovalStatus)[keyof typeof ApprovalStatus];

export interface SalesInvoiceListItemDto {
  publicId: string;
  documentNo: string;
  invoiceDate: string;
  customerNameAr: string;
  customerNameEn: string;
  netTotal: number;
  paidAmount: number;
  currencyCode: string;
  status: DocumentStatusValue;
  paymentStatus: PaymentStatusValue;
  isDelivery: boolean;
  lineCount: number;
}

export interface SalesInvoiceLineDto {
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
  deliveredQty?: number;
  returnedQty?: number;
  returnableQty?: number;
  unitPrice: number;
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  taxRateSnapshot?: number | null;
  batchPublicId?: string | null;
  batchNo?: string | null;
  serialNumbers?: string[];
}

export interface SalesInvoiceAttachmentDto {
  publicId: string;
  salesInvoicePublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export interface SalesInvoiceDetailDto {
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
  currencyPublicId: string;
  currencyCode: string;
  costCenterPublicId?: string | null;
  exchangeRate: number;
  invoiceDate: string;
  dueDate?: string | null;
  status: DocumentStatusValue;
  paymentStatus: PaymentStatusValue;
  isDelivery: boolean;
  deliveryDriverEmployeePublicId?: string | null;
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
  postedAt?: string | null;
  rowVersion?: string | null;
  lines: SalesInvoiceLineDto[];
  attachments: SalesInvoiceAttachmentDto[];
}

export interface SalesInvoicesSummaryDto {
  totalInvoices: number;
  invoicesToday: number;
  collectedAmount: number;
  dueAmount: number;
  monthlySales: number;
  monthlyGrowthPercent: number;
}

export interface SalesInvoicesListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  status?: DocumentStatusValue | null;
  paymentStatus?: PaymentStatusValue | null;
  search?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export type SalesInvoicesSummaryQuery = Omit<
  SalesInvoicesListQuery,
  'pageNumber' | 'pageSize' | 'search'
>;

/** Filters passed from the invoice list to detail prev/next navigation. */
export interface SalesInvoiceNavigationQuery {
  branchPublicId?: string | null;
  status?: DocumentStatusValue | null;
  paymentStatus?: PaymentStatusValue | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface SalesInvoiceNavigationDto {
  previousPublicId: string | null;
  nextPublicId: string | null;
}

export interface SalesInvoiceLineTaxInput {
  taxRatePublicId: string;
  taxRateSnapshot: number;
  taxAmount: number;
}

export interface SalesInvoiceLineInput {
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
  batchPublicId?: string | null;
  lineDiscountType?: number | null;
  lineDiscountValue?: number;
  taxes?: SalesInvoiceLineTaxInput[] | null;
  serialNumbers?: string[] | null;
}

export interface SalesInvoiceDraftPayload {
  branchPublicId: string;
  warehousePublicId: string;
  customerPartnerPublicId: string;
  currencyPublicId: string;
  costCenterPublicId?: string | null;
  invoiceDate: string;
  dueDate?: string | null;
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
  isDelivery?: boolean;
  deliveryDriverEmployeePublicId?: string | null;
  salesPersonUserPublicId?: string | null;
  lines: SalesInvoiceLineInput[];
  rowVersion?: string | null;
}

export interface SalesInvoicePaymentSplitInput {
  paymentMethod: SalesInvoicePaymentMethodValue;
  amount: number;
  safePublicId?: string | null;
  bankAccountPublicId?: string | null;
  electronicWalletPublicId?: string | null;
  paymentReferenceNo?: string | null;
}

export interface PostSalesInvoicePayload {
  paymentSplits?: SalesInvoicePaymentSplitInput[] | null;
  idempotencyKey?: string | null;
}

/** Alias for UI layers expecting backend naming. */
export type PostSalesInvoicePaymentSplit = SalesInvoicePaymentSplitInput;

export interface SalesInvoicePrintLineDto {
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  unitNameAr?: string | null;
  unitNameEn?: string | null;
  qty: number;
  unitPrice: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
  serialNumbers?: string[];
}

export interface SalesInvoicePrintDto {
  publicId: string;
  documentNo: string;
  status: DocumentStatusValue;
  approvalStatus: ApprovalStatusValue;
  paymentStatus: PaymentStatusValue;
    invoiceDate: string;
    dueDate?: string | null;
    createdAt?: string | null;
    createdByNameAr?: string | null;
    createdByNameEn?: string | null;
    layout?: string | null;
  customerCode?: string | null;
  customerNameAr?: string | null;
  customerNameEn?: string | null;
  currencyCode?: string | null;
  branchNameAr?: string | null;
  branchNameEn?: string | null;
  warehouseNameAr?: string | null;
  warehouseNameEn?: string | null;
  notesAr?: string | null;
  notesEn?: string | null;
  exchangeRate: number;
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
  paidAmount: number;
  remainingAmount: number;
  lines: SalesInvoicePrintLineDto[];
  html?: string | null;
}
