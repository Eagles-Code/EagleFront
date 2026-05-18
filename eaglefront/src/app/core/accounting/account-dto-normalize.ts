import type {
  AccountChartRowDto,
  AccountDetailDto,
  AccountLookupDto,
  AccountNature,
  AccountType,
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
