import { buildAccountingReportDocument } from '../../core/print-export/mappers/accounting-report.mapper';
import type { PrintDocumentRequest } from '../../core/print-export/models/print-document.model';
import type { LocaleId } from '../../core/i18n/locale.util';
import type {
  AccountingPeriodListItemDto,
  FiscalYearListItemDto,
  TrialBalancePrintDto,
} from '../../core/models/fiscal-year.model';

export function findCurrentPeriodIndex(periods: AccountingPeriodListItemDto[]): number {
  return periods.findIndex((p) => !p.isClosed);
}

export function pickCurrentFiscalYear(rows: FiscalYearListItemDto[]): FiscalYearListItemDto | null {
  if (!rows.length) {
    return null;
  }
  const open = rows.find((r) => !r.isClosed);
  if (open) {
    return open;
  }
  return [...rows].sort((a, b) => b.startDate.localeCompare(a.startDate))[0] ?? null;
}

export function formatFiscalDate(value: string, locale: 'ar' | 'en'): string {
  if (!value) {
    return '—';
  }
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function formatFiscalDateLong(value: string, locale: 'ar' | 'en'): string {
  if (!value) {
    return '—';
  }
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d);
}

export function fiscalYearLabel(row: FiscalYearListItemDto, locale: 'ar' | 'en'): string {
  return locale === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
}

export function periodLabel(period: AccountingPeriodListItemDto, locale: 'ar' | 'en'): string {
  return locale === 'en' ? period.nameEn || period.nameAr : period.nameAr || period.nameEn;
}

export function periodCode(periodNo: number): string {
  return `P${String(periodNo).padStart(2, '0')}`;
}

/** Display date for a closed period — prefers API `closedAt`, else `endDate`. */
export function periodClosedDisplayDate(
  period: { closedAt: string | null; endDate: string },
  locale: 'ar' | 'en',
): string {
  const raw = period.closedAt?.trim() ? period.closedAt.slice(0, 10) : period.endDate;
  return formatFiscalDate(raw, locale);
}

/** Fiscal year end = start + 12 calendar months − 1 day (e.g. 2025-01-01 → 2025-12-31). */
export function suggestFiscalYearEndDate(startDate: string): string {
  if (!startDate || startDate.length < 10) {
    return '';
  }
  const [y, m, d] = startDate.split('-').map(Number);
  if (!y || !m || !d) {
    return '';
  }
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(Date.UTC(y + 1, m - 1, d));
  end.setUTCDate(end.getUTCDate() - 1);
  const ey = end.getUTCFullYear();
  const em = String(end.getUTCMonth() + 1).padStart(2, '0');
  const ed = String(end.getUTCDate()).padStart(2, '0');
  return `${ey}-${em}-${ed}`;
}

export function isTwelveMonthFiscalSpan(startDate: string, endDate: string): boolean {
  return suggestFiscalYearEndDate(startDate) === endDate;
}

function formatTrialBalanceMoney(n: number, locale: LocaleId): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function buildTrialBalancePrintDocument(
  data: TrialBalancePrintDto,
  locale: LocaleId,
  labels: {
    colCode: string;
    colAccount: string;
    colDebit: string;
    colCredit: string;
    colBalance: string;
  },
): PrintDocumentRequest {
  const branchName = locale === 'en' ? data.branchNameEn : data.branchNameAr;
  const fyName = locale === 'en' ? data.fiscalYearNameEn : data.fiscalYearNameAr;
  return buildAccountingReportDocument({
    title: fyName,
    subtitle: `${data.fiscalYearCode} · ${branchName} · ${data.asOfDate}`,
    columns: [
      { header: labels.colCode },
      { header: labels.colAccount },
      { header: labels.colDebit, align: 'end' },
      { header: labels.colCredit, align: 'end' },
      { header: labels.colBalance, align: 'end' },
    ],
    rows: data.rows.map((r) => [
      r.accountCode,
      locale === 'en' ? r.accountNameEn : r.accountNameAr,
      formatTrialBalanceMoney(r.totalDebit, locale),
      formatTrialBalanceMoney(r.totalCredit, locale),
      formatTrialBalanceMoney(r.netBalance, locale),
    ]),
    locale,
    fileName: `trial-balance-${data.fiscalYearCode}`,
  });
}
