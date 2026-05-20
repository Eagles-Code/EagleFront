import type { BankAccountLedgerLookupDto, SafeLedgerLookupDto } from '../models/ledger-dimension.model';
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

function normalizeLedgerLookupRow(raw: unknown): SafeLedgerLookupDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    code: str(o, 'code', 'Code'),
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    ledgerAccountPublicId: strNull(o, 'ledgerAccountPublicId', 'LedgerAccountPublicId'),
  };
}

export function normalizeSafeLedgerLookup(raw: unknown): SafeLedgerLookupDto {
  return normalizeLedgerLookupRow(raw);
}

export function normalizeBankAccountLedgerLookup(raw: unknown): BankAccountLedgerLookupDto {
  return normalizeLedgerLookupRow(raw);
}
