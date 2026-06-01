import type { PagedResult } from '../models/api-response.model';
import type {
  BankAccountDetailDto,
  BankAccountListItemDto,
  NextBankAccountCodeDto,
} from '../models/bank-account.model';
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
  return s || null;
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

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function currencyFields(o: Record<string, unknown>): {
  currencyPublicId: string;
  currencyCode: string | null;
  currencyNameAr: string | null;
  currencyNameEn: string | null;
} {
  const nested = o['currency'] ?? o['Currency'];
  const nestedO =
    nested && typeof nested === 'object' ? (nested as Record<string, unknown>) : null;

  const currencyPid =
    normalizeGuidString(str(o, 'currencyPublicId', 'CurrencyPublicId')) ||
    str(o, 'currencyPublicId', 'CurrencyPublicId') ||
    (nestedO
      ? normalizeGuidString(str(nestedO, 'publicId', 'PublicId')) || str(nestedO, 'publicId', 'PublicId')
      : '');

  return {
    currencyPublicId: currencyPid || '',
    currencyCode:
      strNull(o, 'currencyCode', 'CurrencyCode') ??
      (nestedO ? strNull(nestedO, 'code', 'Code') : null),
    currencyNameAr:
      strNull(o, 'currencyNameAr', 'CurrencyNameAr') ??
      (nestedO ? strNull(nestedO, 'nameAr', 'NameAr') : null),
    currencyNameEn:
      strNull(o, 'currencyNameEn', 'CurrencyNameEn') ??
      (nestedO ? strNull(nestedO, 'nameEn', 'NameEn') : null),
  };
}

export function normalizeBankAccountListItem(raw: unknown): BankAccountListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const currency = currencyFields(o);
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    currencyPublicId: currency.currencyPublicId,
    currencyCode: currency.currencyCode,
    currencyNameAr: currency.currencyNameAr,
    currencyNameEn: currency.currencyNameEn,
    openingBalance: num(o, 'openingBalance', 'OpeningBalance', 0),
    currentBalance: num(o, 'currentBalance', 'CurrentBalance', 0),
    isActive: bool(o, 'isActive', 'IsActive', true),
    iban: strNull(o, 'iban', 'Iban') ?? strNull(o, 'accountNumber', 'AccountNumber'),
    ledgerAccountCode: strNull(o, 'ledgerAccountCode', 'LedgerAccountCode'),
  };
}

export function normalizeBankAccountDetail(raw: unknown): BankAccountDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = normalizeBankAccountListItem(raw);
  const ledgerPid = strNull(o, 'ledgerAccountPublicId', 'LedgerAccountPublicId');
  return {
    ...base,
    ledgerAccountPublicId: ledgerPid ? normalizeGuidString(ledgerPid) || ledgerPid : null,
  };
}

/** Normalizes API `PagedResult` (camelCase or PascalCase) or a bare array. */
export function normalizePagedBankAccountResult(raw: unknown): PagedResult<BankAccountListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeBankAccountListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeBankAccountListItem(row)) : [];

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

/** `GET /api/treasury/bank-accounts/next-code`. */
export function normalizeNextBankAccountCode(raw: unknown): NextBankAccountCodeDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    suggestedCode: str(o, 'suggestedCode', 'SuggestedCode'),
  };
}

/** `POST /api/treasury/bank-accounts` may return `data` as Guid string or wrapped object. */
export function extractCreatedBankAccountPublicId(raw: unknown): string {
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
