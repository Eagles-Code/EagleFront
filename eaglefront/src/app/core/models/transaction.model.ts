import type { DocumentStatusValue } from './expense.model';
import type { PaymentMethodValue } from '../treasury/payment-method.util';

export const TreasuryTransactionType = {
  CashReceipt: 1,
  CashPayment: 2,
  BankDeposit: 3,
  BankWithdraw: 4,
  TransferBetweenSafes: 5,
  TransferBetweenBanks: 6,
  SafeToBank: 7,
  BankToSafe: 8,
  Expense: 9,
  Income: 10,
  CustomerCollection: 11,
  SupplierPayment: 12,
  OpeningBalance: 13,
  Adjustment: 14,
  WalletToSafe: 15,
  SafeToWallet: 16,
  BankToWallet: 17,
  WalletToBank: 18,
  WalletToWallet: 19,
} as const;

export type TreasuryTransactionTypeValue =
  (typeof TreasuryTransactionType)[keyof typeof TreasuryTransactionType];

export type TransactionTypeFilter = 'all' | 'receipt' | 'payment' | 'transfer' | 'deposit';

export interface TransactionListItemDto {
  publicId: string;
  documentNo: string;
  branchPublicId: string;
  transactionType: TreasuryTransactionTypeValue;
  paymentMethodType: PaymentMethodValue;
  transactionDate: string;
  amount: number;
  currencyPublicId: string;
  currencyCode: string;
  status: DocumentStatusValue;
  safePublicId: string | null;
  bankAccountPublicId: string | null;
  electronicWalletPublicId: string | null;
  partnerPublicId: string | null;
  journalEntryPublicId: string | null;
  targetSafePublicId?: string | null;
  targetBankAccountPublicId?: string | null;
  targetElectronicWalletPublicId?: string | null;
}

export interface TransactionDetailDto extends TransactionListItemDto {
  exchangeRate: number;
  paymentReferenceNo: string | null;
  notes: string | null;
}

export interface TransactionCreatePayload {
  branchPublicId: string;
  transactionType: TreasuryTransactionTypeValue;
  paymentMethodType: PaymentMethodValue;
  transactionDate: string;
  amount: number;
  exchangeRate?: number;
  safePublicId?: string | null;
  bankAccountPublicId?: string | null;
  electronicWalletPublicId?: string | null;
  partnerPublicId?: string | null;
  paymentReferenceNo?: string | null;
  notes?: string | null;
  targetSafePublicId?: string | null;
  targetBankAccountPublicId?: string | null;
  targetElectronicWalletPublicId?: string | null;
}

export type TransactionUpdatePayload = Omit<TransactionCreatePayload, 'branchPublicId'>;

export interface PostTransactionPayload {
  counterpartAccountPublicId?: string | null;
  adjustmentIncreasesCash?: boolean | null;
}

export interface TransactionsListQuery {
  pageNumber: number;
  pageSize: number;
  branchPublicId?: string | null;
  status?: DocumentStatusValue | null;
  transactionType?: TreasuryTransactionTypeValue | null;
  paymentMethodType?: PaymentMethodValue | null;
  search?: string | null;
}

export interface TransactionAttachmentDto {
  publicId: string;
  transactionPublicId: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  uploadedAt: string;
}

export interface TreasuryCashReconciliationItemDto {
  instrument: number;
  publicId: string;
  code: string;
  name: string;
  currentBalance: number;
  currencyId: number;
}
