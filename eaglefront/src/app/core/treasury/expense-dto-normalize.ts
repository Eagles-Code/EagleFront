import type { PagedResult } from '../models/api-response.model';
import type {
  ExpenseAttachmentDto,
  ExpenseDetailDto,
  ExpenseListItemDto,
} from '../models/expense.model';
import {
  DocumentStatus,
  ExpensePaymentMethod,
  type DocumentStatusValue,
  type ExpensePaymentMethodValue,
} from '../models/expense.model';
import { tryParseApiEnum } from '../api/parse-api-enum';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

const EXPENSE_PAYMENT_METHOD_NAMES: Record<string, ExpensePaymentMethodValue> = {
  Cash: ExpensePaymentMethod.Cash,
  Card: ExpensePaymentMethod.Card,
  Wallet: ExpensePaymentMethod.Wallet,
  Cheque: ExpensePaymentMethod.Cheque,
  Instapay: ExpensePaymentMethod.Instapay,
};

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s || null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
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

const DOC_STATUS: Record<string, DocumentStatusValue> = {
  Draft: DocumentStatus.Draft,
  PendingApproval: DocumentStatus.PendingApproval,
  Approved: DocumentStatus.Approved,
  Posted: DocumentStatus.Posted,
  Cancelled: DocumentStatus.Cancelled,
  Closed: DocumentStatus.Closed,
  UnderDelivery: DocumentStatus.UnderDelivery,
  '1': DocumentStatus.Draft,
  '2': DocumentStatus.PendingApproval,
  '3': DocumentStatus.Approved,
  '4': DocumentStatus.Posted,
  '5': DocumentStatus.Cancelled,
  '6': DocumentStatus.Closed,
  '7': DocumentStatus.UnderDelivery,
};

function parsePaymentMethod(raw: unknown): ExpensePaymentMethodValue | null {
  return tryParseApiEnum(raw, EXPENSE_PAYMENT_METHOD_NAMES);
}

function parsePaymentDate(o: Record<string, unknown>): string | null {
  const s = strNull(o, 'paymentDate', 'PaymentDate');
  if (!s) {
    return null;
  }
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function parseStatus(raw: unknown): DocumentStatusValue {
  if (typeof raw === 'number' && DOC_STATUS[String(raw)]) {
    return DOC_STATUS[String(raw)]!;
  }
  if (typeof raw === 'string') {
    const key = raw.trim();
    if (DOC_STATUS[key]) {
      return DOC_STATUS[key]!;
    }
    const n = Number(key);
    if (Number.isFinite(n) && DOC_STATUS[String(n)]) {
      return DOC_STATUS[String(n)]!;
    }
  }
  return DocumentStatus.Draft;
}

export function normalizeExpenseListItem(raw: unknown): ExpenseListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    expenseCategoryPublicId:
      normalizeGuidString(str(o, 'expenseCategoryPublicId', 'ExpenseCategoryPublicId')) ||
      str(o, 'expenseCategoryPublicId', 'ExpenseCategoryPublicId'),
    expenseCategoryNameAr: str(o, 'expenseCategoryNameAr', 'ExpenseCategoryNameAr'),
    expenseCategoryNameEn: str(o, 'expenseCategoryNameEn', 'ExpenseCategoryNameEn'),
    currencyPublicId:
      normalizeGuidString(str(o, 'currencyPublicId', 'CurrencyPublicId')) ||
      str(o, 'currencyPublicId', 'CurrencyPublicId'),
    currencyCode: str(o, 'currencyCode', 'CurrencyCode'),
    amount: num(o, 'amount', 'Amount', 0),
    description: strNull(o, 'description', 'Description'),
    status: parseStatus(o['status'] ?? o['Status']),
    createdAt: str(o, 'createdAt', 'CreatedAt'),
  };
}

export function normalizeExpenseDetail(raw: unknown): ExpenseDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = normalizeExpenseListItem(raw);
  const journalPid = strNull(o, 'journalEntryPublicId', 'JournalEntryPublicId');
  const safePid = strNull(o, 'safePublicId', 'SafePublicId');
  const bankPid = strNull(o, 'bankAccountPublicId', 'BankAccountPublicId');
  const walletPid = strNull(o, 'electronicWalletPublicId', 'ElectronicWalletPublicId');
  return {
    ...base,
    exchangeRate: num(o, 'exchangeRate', 'ExchangeRate', 1),
    journalEntryPublicId: journalPid ? normalizeGuidString(journalPid) || journalPid : null,
    hasAttachment: bool(o, 'hasAttachment', 'HasAttachment', false),
    paymentDate: parsePaymentDate(o),
    paymentMethod: parsePaymentMethod(o['paymentMethod'] ?? o['PaymentMethod']),
    safePublicId: safePid ? normalizeGuidString(safePid) || safePid : null,
    bankAccountPublicId: bankPid ? normalizeGuidString(bankPid) || bankPid : null,
    electronicWalletPublicId: walletPid ? normalizeGuidString(walletPid) || walletPid : null,
    paymentReferenceNo: strNull(o, 'paymentReferenceNo', 'PaymentReferenceNo'),
    costCenterPublicId: (() => {
      const pid = strNull(o, 'costCenterPublicId', 'CostCenterPublicId');
      return pid ? normalizeGuidString(pid) || pid : null;
    })(),
    costCenterCode: strNull(o, 'costCenterCode', 'CostCenterCode'),
    costCenterNameAr: strNull(o, 'costCenterNameAr', 'CostCenterNameAr'),
    costCenterNameEn: strNull(o, 'costCenterNameEn', 'CostCenterNameEn'),
  };
}

export function normalizePagedExpenseResult(raw: unknown): PagedResult<ExpenseListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeExpenseListItem(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }

  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeExpenseListItem(row)) : [];

  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }

  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function normalizeExpenseAttachment(raw: unknown): ExpenseAttachmentDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    expensePublicId:
      normalizeGuidString(str(o, 'expensePublicId', 'ExpensePublicId')) ||
      str(o, 'expensePublicId', 'ExpensePublicId'),
    fileName: str(o, 'fileName', 'FileName'),
    filePath: str(o, 'filePath', 'FilePath'),
    fileSize: num(o, 'fileSize', 'FileSize', 0),
    uploadedAt: str(o, 'uploadedAt', 'UploadedAt'),
  };
}

export function extractCreatedExpensePublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const pid = str(o, 'publicId', 'PublicId') || str(o, 'value', 'Value');
    if (pid) {
      return normalizeGuidString(pid) || pid;
    }
  }
  return '';
}
