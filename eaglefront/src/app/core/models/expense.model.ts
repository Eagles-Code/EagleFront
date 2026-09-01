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

/** TreasuryEnums.PaymentMethodType — used when posting expenses. */
export const ExpensePaymentMethod = {
  Cash: 1,
  Card: 3,
  Wallet: 4,
  Cheque: 5,
  Instapay: 6,
} as const;

export type ExpensePaymentMethodValue = (typeof ExpensePaymentMethod)[keyof typeof ExpensePaymentMethod];

/** `GET /api/treasury/expenses` row */
export interface ExpenseListItemDto {
  publicId: string;
  documentNo: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  expenseCategoryPublicId: string;
  expenseCategoryNameAr: string;
  expenseCategoryNameEn: string;
  currencyPublicId: string;
  currencyCode: string;
  amount: number;
  description: string | null;
  status: DocumentStatusValue;
  createdAt: string;
}

/** `GET /api/treasury/expenses/{publicId}` */
export interface ExpenseDetailDto extends ExpenseListItemDto {
  exchangeRate: number;
  journalEntryPublicId: string | null;
  hasAttachment: boolean;
  paymentDate: string | null;
  paymentMethod: ExpensePaymentMethodValue | null;
  safePublicId: string | null;
  bankAccountPublicId: string | null;
  electronicWalletPublicId: string | null;
  paymentReferenceNo: string | null;
  costCenterPublicId?: string | null;
  costCenterCode?: string | null;
  costCenterNameAr?: string | null;
  costCenterNameEn?: string | null;
}

export interface ExpenseDraftPaymentPayload {
  paymentDate?: string | null;
  paymentMethod?: ExpensePaymentMethodValue | null;
  safePublicId?: string | null;
  bankAccountPublicId?: string | null;
  electronicWalletPublicId?: string | null;
  paymentReferenceNo?: string | null;
}

export interface ExpenseCreatePayload extends ExpenseDraftPaymentPayload {
  branchPublicId: string;
  expenseCategoryPublicId: string;
  currencyPublicId: string;
  amount: number;
  exchangeRate?: number;
  description?: string | null;
  costCenterPublicId?: string | null;
}

export interface ExpenseUpdatePayload extends ExpenseDraftPaymentPayload {
  branchPublicId: string;
  expenseCategoryPublicId: string;
  currencyPublicId: string;
  amount: number;
  exchangeRate?: number;
  description?: string | null;
  costCenterPublicId?: string | null;
}

export interface ExpensesListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  status?: DocumentStatusValue | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface PostExpensePayload {
  paymentDate: string;
  paymentMethod: ExpensePaymentMethodValue;
  safePublicId?: string | null;
  bankAccountPublicId?: string | null;
  electronicWalletPublicId?: string | null;
  paymentReferenceNo?: string | null;
}

export interface ExpenseAttachmentDto {
  publicId: string;
  expensePublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}
