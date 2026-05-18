import type { JournalEntryDetailDto } from '../../core/models/journal-entry.model';

export function openJournalEntryPrintWindow(
  detail: JournalEntryDetailDto,
  labels: {
    title: string;
    documentNoLabel: string;
    entryDateLabel: string;
    branchLabel: string;
    statusLabel: string;
    entryDateValue: string;
    branchValue: string;
    statusValue: string;
    totalDebit: string;
    totalCredit: string;
    colAccountCode: string;
    colAccountName: string;
    colCostCenter: string;
    colDebit: string;
    colCredit: string;
    balanced: string;
  },
  formatLine: (line: JournalEntryDetailDto['lines'][number]) => {
    accountCode: string;
    accountName: string;
    costCenter: string;
  },
  totals: { debit: number; credit: number },
  lang: string,
): void {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const rows = detail.lines
    .map((line) => {
      const cols = formatLine(line);
      return `<tr>
        <td>${escapeHtml(cols.accountCode)}</td>
        <td>${escapeHtml(cols.accountName)}</td>
        <td>${escapeHtml(cols.costCenter)}</td>
        <td class="num">${line.debit.toFixed(2)}</td>
        <td class="num">${line.credit.toFixed(2)}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(detail.documentNo)}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 1.5rem; color: #111; }
  table { width: 100%; border-collapse: collapse; margin-top: 1rem; }
  th, td { border: 1px solid #ccc; padding: 0.4rem 0.6rem; text-align: start; }
  th { background: #f5f5f5; }
  .num { text-align: end; font-variant-numeric: tabular-nums; }
  .meta { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.5rem 1rem; margin: 1rem 0; }
  .meta dt { font-weight: 600; }
  .totals { margin-top: 1rem; font-weight: 600; }
  </style>
</head>
<body>
  <h1>${escapeHtml(labels.title)}</h1>
  <dl class="meta">
    <dt>${escapeHtml(labels.documentNoLabel)}</dt><dd>${escapeHtml(detail.documentNo)}</dd>
    <dt>${escapeHtml(labels.entryDateLabel)}</dt><dd>${escapeHtml(labels.entryDateValue)}</dd>
    <dt>${escapeHtml(labels.branchLabel)}</dt><dd>${escapeHtml(labels.branchValue)}</dd>
    <dt>${escapeHtml(labels.statusLabel)}</dt><dd>${escapeHtml(labels.statusValue)}</dd>
  </dl>
  <table>
    <thead>
      <tr>
        <th>${escapeHtml(labels.colAccountCode)}</th>
        <th>${escapeHtml(labels.colAccountName)}</th>
        <th>${escapeHtml(labels.colCostCenter)}</th>
        <th>${escapeHtml(labels.colDebit)}</th>
        <th>${escapeHtml(labels.colCredit)}</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="totals">
    ${escapeHtml(labels.totalDebit)}: ${totals.debit.toFixed(2)} —
    ${escapeHtml(labels.totalCredit)}: ${totals.credit.toFixed(2)}
    ${totals.debit === totals.credit ? ` (${escapeHtml(labels.balanced)})` : ''}
  </p>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'noopener,noreferrer');
  if (!w) {
    return;
  }
  w.document.write(html);
  w.document.close();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
