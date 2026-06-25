import type { I18nService } from '../../core/i18n/i18n.service';
import { DocumentStatus, type DocumentStatusValue } from '../../core/models/expense.model';
import {
  TreasuryTransactionType,
  type TransactionTypeFilter,
  type TreasuryTransactionTypeValue,
} from '../../core/models/transaction.model';
import { PaymentMethod, type PaymentMethodValue } from '../../core/treasury/payment-method.util';
import { resolveTreasuryError } from '../../core/treasury/treasury-error.util';
import { formatUtcLocalDate } from '../../core/i18n/format-utc-local.util';

export type TransactionStatusFilter = 'all' | 'draft' | 'posted' | 'cancelled';

export const TRANSACTION_STATUS_FILTERS: TransactionStatusFilter[] = [
  'all',
  'draft',
  'posted',
  'cancelled',
];

export const TRANSACTION_TYPE_FILTERS: TransactionTypeFilter[] = [
  'all',
  'receipt',
  'payment',
  'transfer',
  'deposit',
];

export type TransactionUiTab = 'receipt' | 'payment' | 'transfer' | 'adjustment';

export function isTransferTransactionType(type: TreasuryTransactionTypeValue): boolean {
  const transferTypes = transactionTypesForFilter('transfer');
  return !!transferTypes?.includes(type);
}

export type TransferSubType = never;

export function transactionStatusFilterKey(filter: TransactionStatusFilter): string {
  const keys: Record<TransactionStatusFilter, string> = {
    all: 'transactionManagement.filterStatusAll',
    draft: 'transactionManagement.filterStatusDraft',
    posted: 'transactionManagement.filterStatusPosted',
    cancelled: 'transactionManagement.filterStatusCancelled',
  };
  return keys[filter];
}

export function transactionTypeFilterKey(filter: TransactionTypeFilter): string {
  const keys: Record<TransactionTypeFilter, string> = {
    all: 'transactionManagement.filterTypeAll',
    receipt: 'transactionManagement.filterTypeReceipt',
    payment: 'transactionManagement.filterTypePayment',
    transfer: 'transactionManagement.filterTypeTransfer',
    deposit: 'transactionManagement.filterTypeDeposit',
  };
  return keys[filter];
}

export function listQueryFromTransactionStatusFilter(
  filter: TransactionStatusFilter,
): DocumentStatusValue | null {
  switch (filter) {
    case 'draft':
      return DocumentStatus.Draft;
    case 'posted':
      return DocumentStatus.Posted;
    case 'cancelled':
      return DocumentStatus.Cancelled;
    default:
      return null;
  }
}

export function transactionTypesForFilter(
  filter: TransactionTypeFilter,
): TreasuryTransactionTypeValue[] | null {
  switch (filter) {
    case 'receipt':
      return [
        TreasuryTransactionType.CashReceipt,
        TreasuryTransactionType.CustomerCollection,
        TreasuryTransactionType.BankDeposit,
        TreasuryTransactionType.Income,
      ];
    case 'payment':
      return [
        TreasuryTransactionType.CashPayment,
        TreasuryTransactionType.SupplierPayment,
        TreasuryTransactionType.BankWithdraw,
        TreasuryTransactionType.Expense,
      ];
    case 'transfer':
      return [
        TreasuryTransactionType.SafeToBank,
        TreasuryTransactionType.BankToSafe,
        TreasuryTransactionType.TransferBetweenSafes,
        TreasuryTransactionType.TransferBetweenBanks,
        TreasuryTransactionType.WalletToSafe,
        TreasuryTransactionType.SafeToWallet,
        TreasuryTransactionType.BankToWallet,
        TreasuryTransactionType.WalletToBank,
        TreasuryTransactionType.WalletToWallet,
      ];
    case 'deposit':
      return [TreasuryTransactionType.BankDeposit, TreasuryTransactionType.SafeToBank];
    default:
      return null;
  }
}

export function inferUiTabFromDetail(type: TreasuryTransactionTypeValue): TransactionUiTab {
  const transferTypes = transactionTypesForFilter('transfer');
  if (transferTypes?.includes(type)) {
    return 'transfer';
  }
  if (type === TreasuryTransactionType.Adjustment) {
    return 'adjustment';
  }
  const paymentTypes = transactionTypesForFilter('payment');
  if (paymentTypes?.includes(type)) {
    return 'payment';
  }
  return 'receipt';
}

export function inferPartnerRoleFromDetail(
  type: TreasuryTransactionTypeValue,
): 'customer' | 'supplier' {
  if (type === TreasuryTransactionType.SupplierPayment) {
    return 'supplier';
  }
  return 'customer';
}

export function resolveApiTransactionType(
  tab: TransactionUiTab,
  hasPartner: boolean,
  partnerRole: 'customer' | 'supplier',
): TreasuryTransactionTypeValue {
  switch (tab) {
    case 'receipt':
      return hasPartner ? TreasuryTransactionType.CustomerCollection : TreasuryTransactionType.CashReceipt;
    case 'payment':
      return hasPartner ? TreasuryTransactionType.SupplierPayment : TreasuryTransactionType.CashPayment;
    case 'adjustment':
      return TreasuryTransactionType.Adjustment;
    default:
      return partnerRole === 'supplier'
        ? TreasuryTransactionType.SupplierPayment
        : TreasuryTransactionType.CustomerCollection;
  }
}

export function transactionTypeLabelKey(type: TreasuryTransactionTypeValue): string {
  return `transactionManagement.type.${type}`;
}

export function transactionTypeIcon(type: TreasuryTransactionTypeValue): string {
  const receiptTypes: TreasuryTransactionTypeValue[] = [
    TreasuryTransactionType.CashReceipt,
    TreasuryTransactionType.CustomerCollection,
    TreasuryTransactionType.BankDeposit,
    TreasuryTransactionType.Income,
  ];
  const paymentTypes: TreasuryTransactionTypeValue[] = [
    TreasuryTransactionType.CashPayment,
    TreasuryTransactionType.SupplierPayment,
    TreasuryTransactionType.BankWithdraw,
    TreasuryTransactionType.Expense,
  ];
  const transferTypes: TreasuryTransactionTypeValue[] = [
    TreasuryTransactionType.SafeToBank,
    TreasuryTransactionType.BankToSafe,
    TreasuryTransactionType.TransferBetweenSafes,
    TreasuryTransactionType.TransferBetweenBanks,
  ];
  if (receiptTypes.includes(type)) {
    return 'arrow_downward';
  }
  if (paymentTypes.includes(type)) {
    return 'arrow_upward';
  }
  if (transferTypes.includes(type)) {
    return 'swap_horiz';
  }
  if (type === TreasuryTransactionType.Adjustment) {
    return 'sync_alt';
  }
  return 'account_balance_wallet';
}

export function transactionTypeIconClass(type: TreasuryTransactionTypeValue): string {
  const receiptTypes: TreasuryTransactionTypeValue[] = [
    TreasuryTransactionType.CashReceipt,
    TreasuryTransactionType.CustomerCollection,
    TreasuryTransactionType.BankDeposit,
    TreasuryTransactionType.Income,
  ];
  const paymentTypes: TreasuryTransactionTypeValue[] = [
    TreasuryTransactionType.CashPayment,
    TreasuryTransactionType.SupplierPayment,
    TreasuryTransactionType.BankWithdraw,
    TreasuryTransactionType.Expense,
  ];
  if (receiptTypes.includes(type)) {
    return 'tx-icon tx-icon--receipt';
  }
  if (paymentTypes.includes(type)) {
    return 'tx-icon tx-icon--payment';
  }
  return 'tx-icon tx-icon--transfer';
}

export function paymentMethodLabelKey(method: PaymentMethodValue): string {
  const keys: Record<number, string> = {
    [PaymentMethod.Cash]: 'paymentMethod.cash',
    [PaymentMethod.Cheque]: 'paymentMethod.cheque',
    [PaymentMethod.Card]: 'paymentMethod.card',
    [PaymentMethod.Instapay]: 'paymentMethod.instapay',
    [PaymentMethod.Wallet]: 'paymentMethod.wallet',
    [PaymentMethod.BankTransfer]: 'paymentMethod.bankTransfer',
  };
  return keys[method] ?? 'paymentMethod.cash';
}

export function displayTransactionStatusLabelKey(status: DocumentStatusValue): string {
  switch (status) {
    case DocumentStatus.Draft:
      return 'transactionManagement.statusDraft';
    case DocumentStatus.Posted:
      return 'transactionManagement.statusPosted';
    case DocumentStatus.Cancelled:
      return 'transactionManagement.statusCancelled';
    default:
      return 'transactionManagement.statusOther';
  }
}

export function displayTransactionStatusBadgeClass(status: DocumentStatusValue): string {
  switch (status) {
    case DocumentStatus.Draft:
      return 'tx-badge tx-badge--draft';
    case DocumentStatus.Posted:
      return 'tx-badge tx-badge--posted';
    case DocumentStatus.Cancelled:
      return 'tx-badge tx-badge--cancelled';
    default:
      return 'tx-badge';
  }
}

export function canEditTransaction(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canPostTransaction(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canCancelTransaction(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function needsAdjustmentDirectionOnPost(type: TreasuryTransactionTypeValue): boolean {
  return type === TreasuryTransactionType.Adjustment;
}

/** @deprecated Use needsAdjustmentDirectionOnPost — GL accounts resolve automatically on post. */
export function needsCounterpartOnPost(type: TreasuryTransactionTypeValue): boolean {
  return needsAdjustmentDirectionOnPost(type);
}

export function formatTransactionDate(value: string, lang: 'ar' | 'en'): string {
  return formatUtcLocalDate(value, lang);
}

export function resolveTransactionError(err: unknown, i18n: I18nService): string {
  return resolveTreasuryError(err, i18n);
}
