import { parseApiEnum, pickField } from '../api/parse-api-enum';
import type { PagedResult } from '../models/api-response.model';
import type { PartnerLedgerRowDto } from '../models/ledger-dimension.model';
import type {
  PartnerAddressDetailDto,
  PartnerContactDetailDto,
  PartnerDetailDto,
  PartnerListItemDto,
  PartnerLookupItem,
  PartnerPriceListDetailDto,
  PartnerTypeValue,
  BalanceTypeValue,
} from '../models/partner.model';
import { BalanceType, PartnerType } from '../models/partner.model';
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

function numOrNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function resolveOpeningBalance(o: Record<string, unknown>): number {
  const opening = numOrNull(o, 'openingBalance', 'OpeningBalance');
  if (opening !== null) {
    return opening;
  }
  return (
    numOrNull(o, 'balance', 'Balance') ??
    numOrNull(o, 'ledgerBalance', 'LedgerBalance') ??
    numOrNull(o, 'netBalance', 'NetBalance') ??
    0
  );
}

function resolveCurrentBalance(o: Record<string, unknown>): number | null {
  return (
    numOrNull(o, 'currentBalance', 'CurrentBalance') ??
    numOrNull(o, 'balance', 'Balance') ??
    numOrNull(o, 'ledgerBalance', 'LedgerBalance') ??
    numOrNull(o, 'netBalance', 'NetBalance')
  );
}

const PARTNER_TYPE_BY_NAME: Record<string, PartnerTypeValue> = {
  Customer: PartnerType.Customer,
  Supplier: PartnerType.Supplier,
  Both: PartnerType.Both,
};

const BALANCE_TYPE_BY_NAME: Record<string, BalanceTypeValue> = {
  Debit: BalanceType.Debit,
  Credit: BalanceType.Credit,
};

function partnerType(o: Record<string, unknown>): PartnerTypeValue {
  return parseApiEnum(
    pickField(o, 'partnerType', 'PartnerType'),
    PARTNER_TYPE_BY_NAME,
    PartnerType.Customer,
  );
}

function balanceType(o: Record<string, unknown>): BalanceTypeValue {
  return parseApiEnum(
    pickField(o, 'openingBalanceType', 'OpeningBalanceType'),
    BALANCE_TYPE_BY_NAME,
    BalanceType.Debit,
  );
}

function dateOnly(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s ? s.slice(0, 10) : null;
}

export function normalizePartnerListItem(raw: unknown): PartnerListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    code: str(o, 'code', 'Code'),
    partnerType: partnerType(o),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    countryPublicId: strNull(o, 'countryPublicId', 'CountryPublicId'),
    openingBalance: resolveOpeningBalance(o),
    openingBalanceType: balanceType(o),
    currentBalance: resolveCurrentBalance(o),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizePartnerDetail(raw: unknown): PartnerDetailDto {
  const base = normalizePartnerListItem(raw);
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    ...base,
    ledgerAccountPublicId: strNull(o, 'ledgerAccountPublicId', 'LedgerAccountPublicId'),
    ledgerAccountCode: strNull(o, 'ledgerAccountCode', 'LedgerAccountCode'),
    ledgerCurrencyPublicId: strNull(o, 'ledgerCurrencyPublicId', 'LedgerCurrencyPublicId'),
    creditLimit: num(o, 'creditLimit', 'CreditLimit', 0),
    openingBalanceDate: dateOnly(o, 'openingBalanceDate', 'OpeningBalanceDate'),
    currentBalance: numOrNull(o, 'currentBalance', 'CurrentBalance'),
  };
}

export function normalizePartnerLookupItem(raw: unknown): PartnerLookupItem {
  const item = normalizePartnerListItem(raw);
  return {
    publicId: item.publicId,
    code: item.code,
    nameAr: item.nameAr,
    nameEn: item.nameEn,
    partnerType: item.partnerType,
    isActive: item.isActive,
  };
}

export function normalizePartnerLedgerRow(raw: unknown): PartnerLedgerRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    ledgerAccountPublicId: strNull(o, 'ledgerAccountPublicId', 'LedgerAccountPublicId'),
  };
}

export function normalizePagedPartnerResult(raw: unknown): PagedResult<PartnerListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizePartnerListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizePartnerListItem(row)) : [];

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

export function normalizePartnerLookupList(raw: unknown): PartnerLookupItem[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizePartnerLookupItem(row));
}

export function normalizePartnerContact(raw: unknown): PartnerContactDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const partnerPublicId = str(o, 'partnerPublicId', 'PartnerPublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    partnerPublicId: normalizeGuidString(partnerPublicId) || partnerPublicId,
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    isPrimary: bool(o, 'isPrimary', 'IsPrimary', false),
  };
}

export function normalizePartnerContactList(raw: unknown): PartnerContactDetailDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizePartnerContact(row));
}

export function normalizePartnerAddress(raw: unknown): PartnerAddressDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const partnerPublicId = str(o, 'partnerPublicId', 'PartnerPublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    partnerPublicId: normalizeGuidString(partnerPublicId) || partnerPublicId,
    countryPublicId: strNull(o, 'countryPublicId', 'CountryPublicId'),
    isDefault: bool(o, 'isDefault', 'IsDefault', false),
  };
}

export function normalizePartnerAddressList(raw: unknown): PartnerAddressDetailDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizePartnerAddress(row));
}

export function normalizePartnerPriceList(raw: unknown): PartnerPriceListDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const publicId = str(o, 'publicId', 'PublicId');
  const partnerPublicId = str(o, 'partnerPublicId', 'PartnerPublicId');
  const priceListPublicId = str(o, 'priceListPublicId', 'PriceListPublicId');
  return {
    publicId: normalizeGuidString(publicId) || publicId,
    partnerPublicId: normalizeGuidString(partnerPublicId) || partnerPublicId,
    priceListPublicId: normalizeGuidString(priceListPublicId) || priceListPublicId,
    startDate: dateOnly(o, 'startDate', 'StartDate'),
    endDate: dateOnly(o, 'endDate', 'EndDate'),
    isActive: bool(o, 'isActive', 'IsActive', true),
  };
}

export function normalizePartnerPriceListList(raw: unknown): PartnerPriceListDetailDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((row) => normalizePartnerPriceList(row));
}

export function normalizePagedPartnerSubResource<T>(
  raw: unknown,
  mapItem: (row: unknown) => T,
): PagedResult<T> {
  if (Array.isArray(raw)) {
    const items = raw.map(mapItem);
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
  const items = Array.isArray(rawItems) ? rawItems.map(mapItem) : [];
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

/** `POST` may return Guid string or wrapped object. */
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
