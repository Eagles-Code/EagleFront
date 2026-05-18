import type { TrialBalancePrintDto } from '../../core/models/fiscal-year.model';
import type { LocaleId } from '../../core/i18n/locale.util';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMoney(n: number, locale: LocaleId): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function openTrialBalancePrintWindow(data: TrialBalancePrintDto, locale: LocaleId): void {
  const branchName = locale === 'en' ? data.branchNameEn : data.branchNameAr;
  const fyName = locale === 'en' ? data.fiscalYearNameEn : data.fiscalYearNameAr;
  const rows = data.rows
    .map((r) => {
      const name = locale === 'en' ? r.accountNameEn : r.accountNameAr;
      return `<tr>
        <td>${escapeHtml(r.accountCode)}</td>
        <td>${escapeHtml(name)}</td>
        <td style="text-align:end">${formatMoney(r.totalDebit, locale)}</td>
        <td style="text-align:end">${formatMoney(r.totalCredit, locale)}</td>
        <td style="text-align:end">${formatMoney(r.netBalance, locale)}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="${locale === 'ar' ? 'ar' : 'en'}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(fyName)} — ${escapeHtml(data.fiscalYearCode)}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 1.5rem; color: #111; }
    h1 { font-size: 1.25rem; margin: 0 0 0.25rem; }
    .meta { color: #555; margin-bottom: 1rem; font-size: 0.9rem; }
    table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    th, td { border: 1px solid #ccc; padding: 0.4rem 0.5rem; }
    th { background: #f0f0f0; }
  </style>
</head>
<body>
  <h1>${escapeHtml(fyName)}</h1>
  <p class="meta">${escapeHtml(data.fiscalYearCode)} · ${escapeHtml(branchName)} · ${escapeHtml(data.asOfDate)}</p>
  <table>
    <thead>
      <tr>
        <th>Code</th>
        <th>Account</th>
        <th>Debit</th>
        <th>Credit</th>
        <th>Balance</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;

  const w = globalThis.open?.('', '_blank', 'noopener,noreferrer,width=900,height=700');
  if (!w) {
    return;
  }
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}
