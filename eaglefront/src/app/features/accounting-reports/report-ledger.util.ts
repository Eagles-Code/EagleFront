import type { GeneralLedgerRowDto } from '../../core/models/account.model';

export interface LedgerTableRow extends GeneralLedgerRowDto {
  runningBalance: number;
}

export function buildLedgerWithBalance(
  rows: GeneralLedgerRowDto[],
  closingBalance: number | null,
): LedgerTableRow[] {
  if (!rows.length) {
    return [];
  }
  const totalDebit = rows.reduce((s, r) => s + r.debit, 0);
  const totalCredit = rows.reduce((s, r) => s + r.credit, 0);
  const closing = closingBalance ?? totalDebit - totalCredit;
  const opening = closing - (totalDebit - totalCredit);
  let running = opening;
  return rows.map((row) => {
    running += row.debit - row.credit;
    return { ...row, runningBalance: running };
  });
}

export function ledgerTotals(rows: LedgerTableRow[]): {
  opening: number;
  totalDebit: number;
  totalCredit: number;
  closing: number;
} {
  const totalDebit = rows.reduce((s, r) => s + r.debit, 0);
  const totalCredit = rows.reduce((s, r) => s + r.credit, 0);
  const closing = rows.length ? rows[rows.length - 1]!.runningBalance : totalDebit - totalCredit;
  const opening = rows.length
    ? rows[0]!.runningBalance - (rows[0]!.debit - rows[0]!.credit)
    : 0;
  return {
    opening,
    totalDebit,
    totalCredit,
    closing,
  };
}
