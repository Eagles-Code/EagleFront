import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s ? normalizeGuidString(s) || s : null;
}

function numOrNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export interface PartnerBalanceReportRowDto {
  partnerPublicId: string;
  balance: number;
}

/** Normalizes rows from `GET /api/reports/partners/*-balances` (`lines[].totalBalance`). */
export function normalizePartnerBalanceReportRow(raw: unknown): PartnerBalanceReportRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const partnerPublicId =
    strNull(o, 'partnerPublicId', 'PartnerPublicId') ??
    strNull(o, 'publicId', 'PublicId') ??
    '';
  const balance =
    numOrNull(o, 'totalBalance', 'TotalBalance') ??
    numOrNull(o, 'openingBalanceEffect', 'OpeningBalanceEffect') ??
    numOrNull(o, 'balance', 'Balance') ??
    numOrNull(o, 'currentBalance', 'CurrentBalance') ??
    numOrNull(o, 'netBalance', 'NetBalance') ??
    numOrNull(o, 'openingBalance', 'OpeningBalance') ??
    numOrNull(o, 'amount', 'Amount') ??
    0;
  return {
    partnerPublicId,
    balance: balance ?? 0,
  };
}

/** `{ lines: T[] }` payload inside `data` for partner balance reports. */
export function extractPartnerBalanceReportLines(raw: unknown): unknown[] {
  if (!raw || typeof raw !== 'object') {
    return [];
  }
  const o = raw as { lines?: unknown; Lines?: unknown };
  const lines = o.lines ?? o.Lines;
  return Array.isArray(lines) ? lines : [];
}
