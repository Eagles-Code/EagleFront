import type { PagedResult } from '../models/api-response.model';
import type {
  TransactionAttachmentDto,
  TransactionDetailDto,
  TransactionListItemDto,
  TreasuryCashInstrumentMovementItemDto,
  TreasuryCashReconciliationItemDto,
  TreasuryTransactionTypeValue,
} from '../models/transaction.model';
import { TreasuryTransactionType } from '../models/transaction.model';
import { DocumentStatus, type DocumentStatusValue } from '../models/expense.model';
import { PaymentMethod, type PaymentMethodValue } from './payment-method.util';
import { tryParseApiEnum } from '../api/parse-api-enum';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

const TX_TYPE_NAMES: Record<string, TreasuryTransactionTypeValue> = {
  CashReceipt: TreasuryTransactionType.CashReceipt,
  CashPayment: TreasuryTransactionType.CashPayment,
  BankDeposit: TreasuryTransactionType.BankDeposit,
  BankWithdraw: TreasuryTransactionType.BankWithdraw,
  TransferBetweenSafes: TreasuryTransactionType.TransferBetweenSafes,
  TransferBetweenBanks: TreasuryTransactionType.TransferBetweenBanks,
  SafeToBank: TreasuryTransactionType.SafeToBank,
  BankToSafe: TreasuryTransactionType.BankToSafe,
  Expense: TreasuryTransactionType.Expense,
  Income: TreasuryTransactionType.Income,
  CustomerCollection: TreasuryTransactionType.CustomerCollection,
  SupplierPayment: TreasuryTransactionType.SupplierPayment,
  OpeningBalance: TreasuryTransactionType.OpeningBalance,
  Adjustment: TreasuryTransactionType.Adjustment,
  WalletToSafe: TreasuryTransactionType.WalletToSafe,
  SafeToWallet: TreasuryTransactionType.SafeToWallet,
  BankToWallet: TreasuryTransactionType.BankToWallet,
  WalletToBank: TreasuryTransactionType.WalletToBank,
  WalletToWallet: TreasuryTransactionType.WalletToWallet,
};

const PAYMENT_METHOD_NAMES: Record<string, PaymentMethodValue> = {
  Cash: PaymentMethod.Cash,
  BankTransfer: PaymentMethod.BankTransfer,
  Card: PaymentMethod.Card,
  Wallet: PaymentMethod.Wallet,
  Cheque: PaymentMethod.Cheque,
  Instapay: PaymentMethod.Instapay,
};

const DOC_STATUS: Record<string, DocumentStatusValue> = {
  Draft: DocumentStatus.Draft,
  Posted: DocumentStatus.Posted,
  Cancelled: DocumentStatus.Cancelled,
  '1': DocumentStatus.Draft,
  '4': DocumentStatus.Posted,
  '5': DocumentStatus.Cancelled,
};

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  return v === null || v === undefined ? '' : String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s || null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return defaultValue;
  }
  if (typeof v === 'boolean') {
    return v;
  }
  if (typeof v === 'string') {
    return v.toLowerCase() === 'true';
  }
  return Boolean(v);
}

function guidNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const raw = strNull(o, camel, pascal);
  if (!raw) {
    return null;
  }
  return normalizeGuidString(raw) || raw;
}

function parseTxType(raw: unknown): TreasuryTransactionTypeValue {
  return tryParseApiEnum(raw, TX_TYPE_NAMES) ?? TreasuryTransactionType.CashReceipt;
}

function parsePaymentMethod(raw: unknown): PaymentMethodValue {
  return tryParseApiEnum(raw, PAYMENT_METHOD_NAMES) ?? PaymentMethod.Cash;
}

function parseStatus(raw: unknown): DocumentStatusValue {
  if (typeof raw === 'number' && DOC_STATUS[String(raw)]) {
    return DOC_STATUS[String(raw)]!;
  }
  if (typeof raw === 'string' && DOC_STATUS[raw.trim()]) {
    return DOC_STATUS[raw.trim()]!;
  }
  return DocumentStatus.Draft;
}

function parseListItem(raw: unknown): TransactionListItemDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    branchPublicId: normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) || '',
    transactionType: parseTxType(o['transactionType'] ?? o['TransactionType']),
    paymentMethodType: parsePaymentMethod(o['paymentMethodType'] ?? o['PaymentMethodType']),
    transactionDate: str(o, 'transactionDate', 'TransactionDate'),
    amount: num(o, 'amount', 'Amount'),
    currencyPublicId: normalizeGuidString(str(o, 'currencyPublicId', 'CurrencyPublicId')) || '',
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    status: parseStatus(o['status'] ?? o['Status']),
    safePublicId: guidNull(o, 'safePublicId', 'SafePublicId'),
    bankAccountPublicId: guidNull(o, 'bankAccountPublicId', 'BankAccountPublicId'),
    electronicWalletPublicId: guidNull(o, 'electronicWalletPublicId', 'ElectronicWalletPublicId'),
    partnerPublicId: guidNull(o, 'partnerPublicId', 'PartnerPublicId'),
    journalEntryPublicId: guidNull(o, 'journalEntryPublicId', 'JournalEntryPublicId'),
    targetSafePublicId: guidNull(o, 'targetSafePublicId', 'TargetSafePublicId'),
    targetBankAccountPublicId: guidNull(o, 'targetBankAccountPublicId', 'TargetBankAccountPublicId'),
    targetElectronicWalletPublicId: guidNull(
      o,
      'targetElectronicWalletPublicId',
      'TargetElectronicWalletPublicId',
    ),
  };
}

export function normalizeTransactionDetail(raw: unknown): TransactionDetailDto {
  const base = parseListItem(raw);
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    ...base,
    exchangeRate: num(o, 'exchangeRate', 'ExchangeRate', 1),
    paymentReferenceNo: strNull(o, 'paymentReferenceNo', 'PaymentReferenceNo'),
    notes: strNull(o, 'notes', 'Notes'),
  };
}

export function normalizePagedTransactionResult(raw: unknown): PagedResult<TransactionListItemDto> {
  const o = (raw ?? {}) as Record<string, unknown>;
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(parseListItem) : [];
  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize: num(o, 'pageSize', 'PageSize', 10),
    totalCount: num(o, 'totalCount', 'TotalCount'),
    totalPages: num(o, 'totalPages', 'TotalPages'),
  };
}

export function normalizeTransactionAttachment(raw: unknown): TransactionAttachmentDto {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || '',
    transactionPublicId:
      normalizeGuidString(str(o, 'transactionPublicId', 'TransactionPublicId')) || '',
    fileName: str(o, 'fileName', 'FileName'),
    filePath: str(o, 'filePath', 'FilePath'),
    fileSize: num(o, 'fileSize', 'FileSize'),
    uploadedAt: str(o, 'uploadedAt', 'UploadedAt'),
  };
}

export function normalizeCashReconciliationList(raw: unknown): TreasuryCashReconciliationItemDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => {
    const o = (row ?? {}) as Record<string, unknown>;
    return {
      instrument: num(o, 'instrument', 'Instrument') as TreasuryCashReconciliationItemDto['instrument'],
      publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || '',
      code: str(o, 'code', 'Code'),
      name: str(o, 'name', 'Name'),
      branchPublicId: guidNull(o, 'branchPublicId', 'BranchPublicId'),
      currencyId: num(o, 'currencyId', 'CurrencyId'),
      isActive: bool(o, 'isActive', 'IsActive', true),
      openingBalance: num(o, 'openingBalance', 'OpeningBalance'),
      currentBalance: num(o, 'currentBalance', 'CurrentBalance'),
      sumOfAuditDeltas: num(o, 'sumOfAuditDeltas', 'SumOfAuditDeltas'),
      expectedCurrentBalance: num(o, 'expectedCurrentBalance', 'ExpectedCurrentBalance'),
      discrepancy: num(o, 'discrepancy', 'Discrepancy'),
    };
  });
}

export function normalizeCashInstrumentMovementItem(raw: unknown): TreasuryCashInstrumentMovementItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || '',
    balanceBefore: num(o, 'balanceBefore', 'BalanceBefore'),
    balanceAfter: num(o, 'balanceAfter', 'BalanceAfter'),
    signedDelta: num(o, 'signedDelta', 'SignedDelta'),
    operationKind: str(o, 'operationKind', 'OperationKind'),
    createdAtUtc: str(o, 'createdAtUtc', 'CreatedAtUtc'),
    correlationId: (() => {
      const v = strNull(o, 'correlationId', 'CorrelationId');
      return v;
    })(),
    treasuryTransactionPublicId: guidNull(o, 'treasuryTransactionPublicId', 'TreasuryTransactionPublicId'),
  };
}

export function normalizeCashInstrumentMovementList(raw: unknown): TreasuryCashInstrumentMovementItemDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizeCashInstrumentMovementItem(row));
}

export function extractCreatedTransactionPublicId(raw: unknown): string | null {
  if (typeof raw === 'string') {
    return normalizeGuidString(raw) || raw;
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const v = o['publicId'] ?? o['PublicId'] ?? o['value'] ?? o['Value'];
    if (typeof v === 'string') {
      return normalizeGuidString(v) || v;
    }
  }
  return null;
}
