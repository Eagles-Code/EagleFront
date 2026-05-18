import type {
  AccountingPeriodListItemDto,
  FiscalYearDetailDto,
  FiscalYearFinancialSummaryDto,
  FiscalYearListItemDto,
  FiscalYearOperationStatsDto,
  PeriodChangeLogItemDto,
  PeriodPrintDto,
  TrialBalanceDto,
  TrialBalancePrintDto,
  TrialBalanceRowDto,
} from '../models/fiscal-year.model';
import { PeriodChangeAction } from '../models/fiscal-year.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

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
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return defaultValue;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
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

function dateStr(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  const s = String(v);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function dateTimeStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v);
}

export function normalizeFiscalYearListItem(raw: unknown): FiscalYearListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    startDate: dateStr(o, 'startDate', 'StartDate'),
    endDate: dateStr(o, 'endDate', 'EndDate'),
    isClosed: bool(o, 'isClosed', 'IsClosed', false),
  };
}

export function normalizeFiscalYearDetail(raw: unknown): FiscalYearDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = normalizeFiscalYearListItem(raw);
  const remaining = o['remainingPeriodsUntilYearClose'] ?? o['RemainingPeriodsUntilYearClose'];
  return {
    ...base,
    isCurrent: bool(o, 'isCurrent', 'IsCurrent', false),
    remainingPeriodsUntilYearClose:
      remaining !== null && remaining !== undefined ? num(o, 'remainingPeriodsUntilYearClose', 'RemainingPeriodsUntilYearClose', 0) : undefined,
  };
}

export function normalizeAccountingPeriodListItem(raw: unknown): AccountingPeriodListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    periodNo: num(o, 'periodNo', 'PeriodNo', 0),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    startDate: dateStr(o, 'startDate', 'StartDate'),
    endDate: dateStr(o, 'endDate', 'EndDate'),
    isClosed: bool(o, 'isClosed', 'IsClosed', false),
    closedAt: dateTimeStr(o, 'closedAt', 'ClosedAt'),
    journalEntryCount: num(o, 'journalEntryCount', 'JournalEntryCount', 0),
  };
}

export function normalizeFinancialSummary(raw: unknown): FiscalYearFinancialSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    openingBalance: num(o, 'openingBalance', 'OpeningBalance'),
    currentBalance: num(o, 'currentBalance', 'CurrentBalance'),
    balanceChangePercent: numNull(o, 'balanceChangePercent', 'BalanceChangePercent'),
    asOfDate: dateStr(o, 'asOfDate', 'AsOfDate'),
  };
}

export function normalizeOperationStats(raw: unknown): FiscalYearOperationStatsDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    salesInvoiceCount: num(o, 'salesInvoiceCount', 'SalesInvoiceCount'),
    purchaseInvoiceCount: num(o, 'purchaseInvoiceCount', 'PurchaseInvoiceCount'),
    receiptVoucherCount: num(o, 'receiptVoucherCount', 'ReceiptVoucherCount'),
    paymentVoucherCount: num(o, 'paymentVoucherCount', 'PaymentVoucherCount'),
    partnerSettlementCount: num(o, 'partnerSettlementCount', 'PartnerSettlementCount'),
  };
}

function normalizeTrialBalanceRow(raw: unknown): TrialBalanceRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    accountPublicId: normalizeGuidString(str(o, 'accountPublicId', 'AccountPublicId')) || str(o, 'accountPublicId', 'AccountPublicId'),
    accountCode: str(o, 'accountCode', 'AccountCode'),
    accountNameAr: str(o, 'accountNameAr', 'AccountNameAr'),
    accountNameEn: str(o, 'accountNameEn', 'AccountNameEn'),
    totalDebit: num(o, 'totalDebit', 'TotalDebit'),
    totalCredit: num(o, 'totalCredit', 'TotalCredit'),
    netBalance: num(o, 'netBalance', 'NetBalance'),
  };
}

export function normalizeTrialBalance(raw: unknown): TrialBalanceDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rowsRaw = o['rows'] ?? o['Rows'];
  const rows = Array.isArray(rowsRaw) ? rowsRaw.map((r) => normalizeTrialBalanceRow(r)) : [];
  return {
    fiscalYearPublicId: normalizeGuidString(str(o, 'fiscalYearPublicId', 'FiscalYearPublicId')) || str(o, 'fiscalYearPublicId', 'FiscalYearPublicId'),
    fiscalYearCode: str(o, 'fiscalYearCode', 'FiscalYearCode'),
    asOfDate: dateStr(o, 'asOfDate', 'AsOfDate'),
    rows,
  };
}

export function normalizeTrialBalancePrint(raw: unknown): TrialBalancePrintDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = normalizeTrialBalance(raw);
  return {
    ...base,
    fiscalYearNameAr: str(o, 'fiscalYearNameAr', 'FiscalYearNameAr'),
    fiscalYearNameEn: str(o, 'fiscalYearNameEn', 'FiscalYearNameEn'),
    branchPublicId: normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) || str(o, 'branchPublicId', 'BranchPublicId'),
    branchNameAr: str(o, 'branchNameAr', 'BranchNameAr'),
    branchNameEn: str(o, 'branchNameEn', 'BranchNameEn'),
    layout: str(o, 'layout', 'Layout') || 'default',
  };
}

export function normalizePeriodChangeLogItem(raw: unknown): PeriodChangeLogItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const action = num(o, 'action', 'Action', PeriodChangeAction.Closed);
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    periodPublicId: normalizeGuidString(str(o, 'periodPublicId', 'PeriodPublicId')) || str(o, 'periodPublicId', 'PeriodPublicId'),
    periodNo: num(o, 'periodNo', 'PeriodNo'),
    periodNameAr: str(o, 'periodNameAr', 'PeriodNameAr'),
    periodNameEn: str(o, 'periodNameEn', 'PeriodNameEn'),
    action: action === PeriodChangeAction.Reopened ? PeriodChangeAction.Reopened : PeriodChangeAction.Closed,
    occurredAt: str(o, 'occurredAt', 'OccurredAt'),
    userDisplayName: str(o, 'userDisplayName', 'UserDisplayName'),
  };
}

export function normalizePagedPeriodChangeLogItems<T extends { items?: unknown }>(data: T): T {
  const items = data.items;
  if (!Array.isArray(items)) {
    return data;
  }
  return {
    ...data,
    items: items.map((row) => normalizePeriodChangeLogItem(row)),
  };
}

export function normalizePeriodPrint(raw: unknown): PeriodPrintDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    fiscalYearPublicId: normalizeGuidString(str(o, 'fiscalYearPublicId', 'FiscalYearPublicId')) || str(o, 'fiscalYearPublicId', 'FiscalYearPublicId'),
    fiscalYearCode: str(o, 'fiscalYearCode', 'FiscalYearCode'),
    fiscalYearNameAr: str(o, 'fiscalYearNameAr', 'FiscalYearNameAr'),
    fiscalYearNameEn: str(o, 'fiscalYearNameEn', 'FiscalYearNameEn'),
    periodPublicId: normalizeGuidString(str(o, 'periodPublicId', 'PeriodPublicId')) || str(o, 'periodPublicId', 'PeriodPublicId'),
    periodNo: num(o, 'periodNo', 'PeriodNo'),
    periodNameAr: str(o, 'periodNameAr', 'PeriodNameAr'),
    periodNameEn: str(o, 'periodNameEn', 'PeriodNameEn'),
    startDate: dateStr(o, 'startDate', 'StartDate'),
    endDate: dateStr(o, 'endDate', 'EndDate'),
    isClosed: bool(o, 'isClosed', 'IsClosed'),
    closedAt: dateTimeStr(o, 'closedAt', 'ClosedAt'),
    journalEntryCount: num(o, 'journalEntryCount', 'JournalEntryCount'),
    layout: str(o, 'layout', 'Layout') || 'default',
  };
}

export function normalizePagedFiscalYearItems<T extends { items?: unknown }>(data: T): T {
  const items = data.items;
  if (!Array.isArray(items)) {
    return data;
  }
  return {
    ...data,
    items: items.map((row) => normalizeFiscalYearListItem(row)),
  };
}

export function extractCreatedPublicId(raw: unknown): string {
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
