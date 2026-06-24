import type { PagedResult } from '../models/api-response.model';
import type { ChequeDetailDto, ChequeListItemDto } from '../models/cheque.model';
import {
  NoteInstrumentDirection,
  NoteInstrumentStatus,
  type NoteInstrumentDirectionValue,
  type NoteInstrumentStatusValue,
} from '../models/cheque.model';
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

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

const DIRECTION: Record<string, NoteInstrumentDirectionValue> = {
  Receivable: NoteInstrumentDirection.Receivable,
  Payable: NoteInstrumentDirection.Payable,
  '1': NoteInstrumentDirection.Receivable,
  '2': NoteInstrumentDirection.Payable,
};

const STATUS: Record<string, NoteInstrumentStatusValue> = {
  Outstanding: NoteInstrumentStatus.Outstanding,
  Deposited: NoteInstrumentStatus.Deposited,
  Collected: NoteInstrumentStatus.Collected,
  Paid: NoteInstrumentStatus.Paid,
  Cancelled: NoteInstrumentStatus.Cancelled,
  Bounced: NoteInstrumentStatus.Bounced,
  '1': NoteInstrumentStatus.Outstanding,
  '2': NoteInstrumentStatus.Deposited,
  '3': NoteInstrumentStatus.Collected,
  '4': NoteInstrumentStatus.Paid,
  '5': NoteInstrumentStatus.Cancelled,
  '6': NoteInstrumentStatus.Bounced,
};

function parseEnum<T extends string | number>(
  raw: unknown,
  map: Record<string, T>,
  fallback: T,
): T {
  if (typeof raw === 'number' && map[String(raw)]) {
    return map[String(raw)]!;
  }
  if (typeof raw === 'string') {
    const key = raw.trim();
    if (map[key]) {
      return map[key]!;
    }
    const n = Number(key);
    if (Number.isFinite(n) && map[String(n)]) {
      return map[String(n)]!;
    }
  }
  return fallback;
}

export function normalizeChequeListItem(raw: unknown): ChequeListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    instrumentNumber: str(o, 'instrumentNumber', 'InstrumentNumber'),
    direction: parseEnum(o['direction'] ?? o['Direction'], DIRECTION, NoteInstrumentDirection.Receivable),
    status: parseEnum(o['status'] ?? o['Status'], STATUS, NoteInstrumentStatus.Outstanding),
    amount: num(o, 'amount', 'Amount', 0),
    currencyPublicId:
      normalizeGuidString(str(o, 'currencyPublicId', 'CurrencyPublicId')) ||
      str(o, 'currencyPublicId', 'CurrencyPublicId'),
    issueDate: str(o, 'issueDate', 'IssueDate'),
    bankAccountPublicId:
      normalizeGuidString(str(o, 'bankAccountPublicId', 'BankAccountPublicId')) ||
      str(o, 'bankAccountPublicId', 'BankAccountPublicId'),
    bankAccountNameAr: strNull(o, 'bankAccountNameAr', 'BankAccountNameAr'),
    bankAccountNameEn: strNull(o, 'bankAccountNameEn', 'BankAccountNameEn'),
    partnerNameAr: strNull(o, 'partnerNameAr', 'PartnerNameAr'),
    partnerNameEn: strNull(o, 'partnerNameEn', 'PartnerNameEn'),
  };
}

export function normalizeChequeDetail(raw: unknown): ChequeDetailDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const base = normalizeChequeListItem(raw);
  const partnerPid = strNull(o, 'partnerPublicId', 'PartnerPublicId');
  const originJe = strNull(o, 'originJournalEntryPublicId', 'OriginJournalEntryPublicId');
  const settleJe = strNull(o, 'settlementJournalEntryPublicId', 'SettlementJournalEntryPublicId');
  return {
    ...base,
    exchangeRate: num(o, 'exchangeRate', 'ExchangeRate', 1),
    partnerPublicId: partnerPid ? normalizeGuidString(partnerPid) || partnerPid : null,
    referenceEntityType: strNull(o, 'referenceEntityType', 'ReferenceEntityType'),
    referenceEntityId: num(o, 'referenceEntityId', 'ReferenceEntityId', 0) || null,
    originJournalEntryPublicId: originJe ? normalizeGuidString(originJe) || originJe : null,
    settlementJournalEntryPublicId: settleJe ? normalizeGuidString(settleJe) || settleJe : null,
  };
}

export function normalizePagedChequeResult(raw: unknown): PagedResult<ChequeListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeChequeListItem(row));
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
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeChequeListItem(row)) : [];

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
