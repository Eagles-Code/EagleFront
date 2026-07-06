import type {
  AccountChartRowDto,
  AccountDetailDto,
  AccountLookupDto,
  AccountNature,
  AccountStatementDetailReportDto,
  AccountStatementLineDto,
  AccountStatementSummaryReportDto,
  AccountStatementSummaryRowDto,
  AccountStatementSummaryTotalsDto,
  AccountType,
  FixedAssetAccountNetBalanceDto,
  GeneralLedgerRowDto,
  NextAccountCodeDto,
  TrialBalanceRowDto,
} from '../models/account.model';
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
  const s = String(v).trim();
  return s ? normalizeGuidString(s) || s : null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return defaultValue;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

function int(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  return Math.trunc(num(o, camel, pascal, defaultValue));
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

function accountType(o: Record<string, unknown>): AccountType {
  const n = int(o, 'accountType', 'AccountType', 1);
  if (n >= 1 && n <= 6) {
    return n as AccountType;
  }
  return 1;
}

function accountNature(o: Record<string, unknown>): AccountNature {
  const n = int(o, 'nature', 'Nature', 1);
  return n === 2 ? 2 : 1;
}

export function normalizeAccountChartRow(raw: unknown): AccountChartRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    parentAccountPublicId: strNull(o, 'parentAccountPublicId', 'ParentAccountPublicId'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    accountType: accountType(o),
    nature: accountNature(o),
    levelNo: int(o, 'levelNo', 'LevelNo', 1),
    isLeaf: bool(o, 'isLeaf', 'IsLeaf'),
    allowPosting: bool(o, 'allowPosting', 'AllowPosting'),
    isControlAccount: bool(o, 'isControlAccount', 'IsControlAccount'),
    currencyPublicId: strNull(o, 'currencyPublicId', 'CurrencyPublicId'),
    currencyCode: strNull(o, 'currencyCode', 'CurrencyCode'),
    isSystem: bool(o, 'isSystem', 'IsSystem'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizeAccountDetail(raw: unknown): AccountDetailDto {
  const row = normalizeAccountChartRow(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const parentCode = str(o, 'parentAccountCode', 'ParentAccountCode');
  return {
    ...row,
    parentAccountCode: parentCode || null,
  };
}

export function normalizeAccountLookup(raw: unknown): AccountLookupDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    allowPosting: bool(o, 'allowPosting', 'AllowPosting'),
    isLeaf: bool(o, 'isLeaf', 'IsLeaf'),
  };
}

export function normalizeNextAccountCode(raw: unknown): NextAccountCodeDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    suggestedCode: str(o, 'suggestedCode', 'SuggestedCode'),
    formatDescriptionEn: str(o, 'formatDescriptionEn', 'FormatDescriptionEn'),
    formatDescriptionAr: str(o, 'formatDescriptionAr', 'FormatDescriptionAr'),
  };
}

export function normalizeTrialBalanceRow(raw: unknown): TrialBalanceRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    accountPublicId:
      normalizeGuidString(str(o, 'accountPublicId', 'AccountPublicId')) ||
      str(o, 'accountPublicId', 'AccountPublicId'),
    accountCode: str(o, 'accountCode', 'AccountCode'),
    accountNameAr: str(o, 'accountNameAr', 'AccountNameAr'),
    accountNameEn: str(o, 'accountNameEn', 'AccountNameEn'),
    totalDebit: num(o, 'totalDebit', 'TotalDebit'),
    totalCredit: num(o, 'totalCredit', 'TotalCredit'),
    netBalance: num(o, 'netBalance', 'NetBalance'),
  };
}

export function normalizeFixedAssetAccountNetBalance(raw: unknown): FixedAssetAccountNetBalanceDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    assetAccountPublicId:
      normalizeGuidString(str(o, 'assetAccountPublicId', 'AssetAccountPublicId')) ||
      str(o, 'assetAccountPublicId', 'AssetAccountPublicId'),
    accumulatedDepreciationAccountPublicId:
      normalizeGuidString(str(o, 'accumulatedDepreciationAccountPublicId', 'AccumulatedDepreciationAccountPublicId')) ||
      str(o, 'accumulatedDepreciationAccountPublicId', 'AccumulatedDepreciationAccountPublicId'),
    costBalance: num(o, 'costBalance', 'CostBalance'),
    accumulatedDepreciationBalance: num(o, 'accumulatedDepreciationBalance', 'AccumulatedDepreciationBalance'),
    netBookValue: num(o, 'netBookValue', 'NetBookValue'),
  };
}

export function normalizeGeneralLedgerRow(raw: unknown): GeneralLedgerRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const entryRaw = o['entryDate'] ?? o['EntryDate'];
  let entryDate = '';
  if (entryRaw instanceof Date) {
    entryDate = entryRaw.toISOString();
  } else if (entryRaw) {
    entryDate = String(entryRaw);
  }
  return {
    entryDate,
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    journalEntryPublicId:
      normalizeGuidString(str(o, 'journalEntryPublicId', 'JournalEntryPublicId')) ||
      str(o, 'journalEntryPublicId', 'JournalEntryPublicId'),
    accountCode: str(o, 'accountCode', 'AccountCode'),
    accountNameAr: str(o, 'accountNameAr', 'AccountNameAr'),
    accountNameEn: str(o, 'accountNameEn', 'AccountNameEn'),
    debit: num(o, 'debit', 'Debit'),
    credit: num(o, 'credit', 'Credit'),
  };
}

function dateOnlyStr(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (!v) {
    return '';
  }
  const s = String(v);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function isoDateTime(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v instanceof Date) {
    return v.toISOString();
  }
  return v ? String(v) : '';
}

export function normalizeAccountStatementSummaryRow(raw: unknown): AccountStatementSummaryRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    accountPublicId:
      normalizeGuidString(str(o, 'accountPublicId', 'AccountPublicId')) ||
      str(o, 'accountPublicId', 'AccountPublicId'),
    parentAccountPublicId: strNull(o, 'parentAccountPublicId', 'ParentAccountPublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    linkedEntityNameAr: strNull(o, 'linkedEntityNameAr', 'LinkedEntityNameAr'),
    linkedEntityNameEn: strNull(o, 'linkedEntityNameEn', 'LinkedEntityNameEn'),
    depth: int(o, 'depth', 'Depth'),
    isGroup: bool(o, 'isGroup', 'IsGroup'),
    openingBalance: num(o, 'openingBalance', 'OpeningBalance'),
    periodDebit: num(o, 'periodDebit', 'PeriodDebit'),
    periodCredit: num(o, 'periodCredit', 'PeriodCredit'),
    closingBalance: num(o, 'closingBalance', 'ClosingBalance'),
  };
}

function normalizeAccountStatementSummaryTotals(raw: unknown): AccountStatementSummaryTotalsDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    openingBalance: num(o, 'openingBalance', 'OpeningBalance'),
    periodDebit: num(o, 'periodDebit', 'PeriodDebit'),
    periodCredit: num(o, 'periodCredit', 'PeriodCredit'),
    closingBalance: num(o, 'closingBalance', 'ClosingBalance'),
  };
}

export function normalizeAccountStatementSummaryReport(raw: unknown): AccountStatementSummaryReportDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rowsRaw = o['rows'] ?? o['Rows'];
  const rows = Array.isArray(rowsRaw) ? rowsRaw.map((r) => normalizeAccountStatementSummaryRow(r)) : [];
  return {
    parentAccountPublicId: strNull(o, 'parentAccountPublicId', 'ParentAccountPublicId'),
    parentAccountCode: strNull(o, 'parentAccountCode', 'ParentAccountCode'),
    parentAccountNameAr: strNull(o, 'parentAccountNameAr', 'ParentAccountNameAr'),
    parentAccountNameEn: strNull(o, 'parentAccountNameEn', 'ParentAccountNameEn'),
    fromDate: dateOnlyStr(o, 'fromDate', 'FromDate'),
    toDate: dateOnlyStr(o, 'toDate', 'ToDate'),
    rows,
    totals: normalizeAccountStatementSummaryTotals(o['totals'] ?? o['Totals']),
  };
}

export function normalizeAccountStatementLine(raw: unknown): AccountStatementLineDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    entryDate: isoDateTime(o, 'entryDate', 'EntryDate'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    journalEntryPublicId:
      normalizeGuidString(str(o, 'journalEntryPublicId', 'JournalEntryPublicId')) ||
      str(o, 'journalEntryPublicId', 'JournalEntryPublicId'),
    descriptionAr: str(o, 'descriptionAr', 'DescriptionAr'),
    descriptionEn: str(o, 'descriptionEn', 'DescriptionEn'),
    debit: num(o, 'debit', 'Debit'),
    credit: num(o, 'credit', 'Credit'),
    balance: num(o, 'balance', 'Balance'),
  };
}

export function normalizeAccountStatementDetailReport(raw: unknown): AccountStatementDetailReportDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(linesRaw) ? linesRaw.map((l) => normalizeAccountStatementLine(l)) : [];
  return {
    accountPublicId:
      normalizeGuidString(str(o, 'accountPublicId', 'AccountPublicId')) ||
      str(o, 'accountPublicId', 'AccountPublicId'),
    accountCode: str(o, 'accountCode', 'AccountCode'),
    accountNameAr: str(o, 'accountNameAr', 'AccountNameAr'),
    accountNameEn: str(o, 'accountNameEn', 'AccountNameEn'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    fromDate: dateOnlyStr(o, 'fromDate', 'FromDate'),
    toDate: dateOnlyStr(o, 'toDate', 'ToDate'),
    openingBalance: num(o, 'openingBalance', 'OpeningBalance'),
    periodDebit: num(o, 'periodDebit', 'PeriodDebit'),
    periodCredit: num(o, 'periodCredit', 'PeriodCredit'),
    closingBalance: num(o, 'closingBalance', 'ClosingBalance'),
    lines,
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
