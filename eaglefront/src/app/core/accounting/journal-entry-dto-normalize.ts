import {
  JournalEntryStatus,
  JournalEntryPurpose,
  type JournalEntryDetailDto,
  type JournalEntryLineDetailDto,
  type JournalEntryListItemDto,
} from '../models/journal-entry.model';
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

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Guid string, or legacy numeric id stringified for display-only references. */
function refIdNull(
  o: Record<string, unknown>,
  camelKeys: string[],
  pascalKeys: string[],
): string | null {
  for (let i = 0; i < camelKeys.length; i++) {
    const guid = strNull(o, camelKeys[i], pascalKeys[i]);
    if (guid) {
      return guid;
    }
  }
  for (let i = 0; i < camelKeys.length; i++) {
    const n = numNull(o, camelKeys[i], pascalKeys[i]);
    if (n !== null) {
      return String(n);
    }
  }
  return null;
}

function parseStatus(raw: unknown): JournalEntryStatus {
  if (typeof raw === 'string') {
    const named = raw.toLowerCase();
    if (named === 'draft') return JournalEntryStatus.Draft;
    if (named === 'posted') return JournalEntryStatus.Posted;
    if (named === 'reversed') return JournalEntryStatus.Reversed;
    if (named === 'cancelled' || named === 'canceled') return JournalEntryStatus.Cancelled;
  }
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (n === JournalEntryStatus.Posted) return JournalEntryStatus.Posted;
  if (n === JournalEntryStatus.Reversed) return JournalEntryStatus.Reversed;
  if (n === JournalEntryStatus.Cancelled) return JournalEntryStatus.Cancelled;
  return JournalEntryStatus.Draft;
}

function parseEntryPurpose(raw: unknown): JournalEntryPurpose {
  if (typeof raw === 'string') {
    const named = raw.trim().toLowerCase();
    if (named === 'reversal') {
      return JournalEntryPurpose.Reversal;
    }
    return JournalEntryPurpose.None;
  }
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (n === JournalEntryPurpose.Reversal) {
    return JournalEntryPurpose.Reversal;
  }
  return JournalEntryPurpose.None;
}

export function normalizeJournalEntryListItem(raw: unknown): JournalEntryListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) || str(o, 'branchPublicId', 'BranchPublicId'),
    entryDate: str(o, 'entryDate', 'EntryDate'),
    status: parseStatus(o['status'] ?? o['Status']),
    entryPurpose: parseEntryPurpose(o['entryPurpose'] ?? o['EntryPurpose']),
    hasReversalEntry: Boolean(o['hasReversalEntry'] ?? o['HasReversalEntry']),
    totalDebit: num(o, 'totalDebit', 'TotalDebit'),
    totalCredit: num(o, 'totalCredit', 'TotalCredit'),
  };
}

export function normalizeJournalEntryLineDetail(raw: unknown): JournalEntryLineDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    accountPublicId:
      normalizeGuidString(str(o, 'accountPublicId', 'AccountPublicId')) ||
      str(o, 'accountPublicId', 'AccountPublicId'),
    accountCode: str(o, 'accountCode', 'AccountCode'),
    accountNameAr: str(o, 'accountNameAr', 'AccountNameAr'),
    accountNameEn: str(o, 'accountNameEn', 'AccountNameEn'),
    debit: num(o, 'debit', 'Debit'),
    credit: num(o, 'credit', 'Credit'),
    currencyPublicId:
      normalizeGuidString(str(o, 'currencyPublicId', 'CurrencyPublicId')) ||
      str(o, 'currencyPublicId', 'CurrencyPublicId'),
    currencyCode: strNull(o, 'currencyCode', 'CurrencyCode'),
    exchangeRate: num(o, 'exchangeRate', 'ExchangeRate', 1),
    partnerPublicId: strNull(o, 'partnerPublicId', 'PartnerPublicId'),
    safePublicId: strNull(o, 'safePublicId', 'SafePublicId'),
    bankAccountPublicId: strNull(o, 'bankAccountPublicId', 'BankAccountPublicId'),
    costCenterPublicId: strNull(o, 'costCenterPublicId', 'CostCenterPublicId'),
  };
}

export function normalizeJournalEntryDetail(raw: unknown): JournalEntryDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const linesRaw = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(linesRaw) ? linesRaw.map((row) => normalizeJournalEntryLineDetail(row)) : [];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) || str(o, 'branchPublicId', 'BranchPublicId'),
    entryDate: str(o, 'entryDate', 'EntryDate'),
    status: parseStatus(o['status'] ?? o['Status']),
    referenceEntityType: strNull(o, 'referenceEntityType', 'ReferenceEntityType'),
    referenceEntityId: refIdNull(o, ['referenceEntityId'], ['ReferenceEntityId']),
    reversedEntryPublicId: refIdNull(
      o,
      ['reversedEntryPublicId'],
      ['ReversedEntryPublicId'],
    ) ?? refIdNull(o, ['reversedEntryId'], ['ReversedEntryId']),
    reversalEntryPublicId: refIdNull(
      o,
      ['reversalEntryPublicId'],
      ['ReversalEntryPublicId'],
    ),
    entryPurpose: parseEntryPurpose(o['entryPurpose'] ?? o['EntryPurpose']),
    notesAr: strNull(o, 'notesAr', 'NotesAr'),
    notesEn: strNull(o, 'notesEn', 'NotesEn'),
    lines,
  };
}

export function normalizePagedJournalEntryItems<T extends { items?: unknown }>(data: T): T {
  const items = data.items;
  if (!Array.isArray(items)) {
    return data;
  }
  return {
    ...data,
    items: items.map((row) => normalizeJournalEntryListItem(row)),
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
