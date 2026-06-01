import type { PagedResult } from '../models/api-response.model';
import type {
  ExpenseCategoryDetailDto,
  ExpenseCategoryListItemDto,
} from '../models/expense-category.model';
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

function expenseAccountFields(o: Record<string, unknown>): {
  defaultExpenseAccountPublicId: string | null;
  defaultExpenseAccountCode: string | null;
  defaultExpenseAccountNameAr: string | null;
  defaultExpenseAccountNameEn: string | null;
} {
  const nested =
    o['defaultExpenseAccount'] ??
    o['DefaultExpenseAccount'] ??
    o['ledgerAccount'] ??
    o['LedgerAccount'] ??
    o['expenseAccount'] ??
    o['ExpenseAccount'];
  const nestedO =
    nested && typeof nested === 'object' ? (nested as Record<string, unknown>) : null;

  const accountPid =
    strNull(o, 'defaultExpenseAccountPublicId', 'DefaultExpenseAccountPublicId') ??
    strNull(o, 'ledgerAccountPublicId', 'LedgerAccountPublicId') ??
    strNull(o, 'expenseAccountPublicId', 'ExpenseAccountPublicId') ??
    (nestedO ? strNull(nestedO, 'publicId', 'PublicId') : null);

  return {
    defaultExpenseAccountPublicId: accountPid
      ? normalizeGuidString(accountPid) || accountPid
      : null,
    defaultExpenseAccountCode:
      strNull(o, 'defaultExpenseAccountCode', 'DefaultExpenseAccountCode') ??
      strNull(o, 'ledgerAccountCode', 'LedgerAccountCode') ??
      (nestedO ? strNull(nestedO, 'code', 'Code') : null),
    defaultExpenseAccountNameAr:
      strNull(o, 'defaultExpenseAccountNameAr', 'DefaultExpenseAccountNameAr') ??
      strNull(o, 'ledgerAccountNameAr', 'LedgerAccountNameAr') ??
      (nestedO ? strNull(nestedO, 'nameAr', 'NameAr') : null),
    defaultExpenseAccountNameEn:
      strNull(o, 'defaultExpenseAccountNameEn', 'DefaultExpenseAccountNameEn') ??
      strNull(o, 'ledgerAccountNameEn', 'LedgerAccountNameEn') ??
      (nestedO ? strNull(nestedO, 'nameEn', 'NameEn') : null),
  };
}

export function normalizeExpenseCategoryListItem(raw: unknown): ExpenseCategoryListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const account = expenseAccountFields(o);
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    isActive: bool(o, 'isActive', 'IsActive', true),
    ...account,
  };
}

export function normalizeExpenseCategoryDetail(raw: unknown): ExpenseCategoryDetailDto {
  return normalizeExpenseCategoryListItem(raw);
}

export function normalizePagedExpenseCategoryResult(
  raw: unknown,
): PagedResult<ExpenseCategoryListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeExpenseCategoryListItem(row));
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
  const items = Array.isArray(rawItems)
    ? rawItems.map((row) => normalizeExpenseCategoryListItem(row))
    : [];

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

export function extractCreatedExpenseCategoryPublicId(raw: unknown): string {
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
