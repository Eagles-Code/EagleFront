import type { JournalEntryDetailDto } from '../../core/models/journal-entry.model';

export interface JournalPrintColumnFlags {
  currency: boolean;
  exchangeRate: boolean;
  partner: boolean;
  safe: boolean;
  bank: boolean;
}

export interface JournalPrintLineColumns {
  accountCode: string;
  accountName: string;
  costCenter: string;
  currency: string;
  exchangeRate: string;
  partner: string;
  safe: string;
  bank: string;
}

export function journalPrintColumnFlags(detail: JournalEntryDetailDto): JournalPrintColumnFlags {
  const lines = detail.lines;
  return {
    currency: lines.some((l) => !!(l.currencyCode?.trim() || l.currencyPublicId)),
    exchangeRate: lines.some((l) => l.exchangeRate !== 1),
    partner: lines.some((l) => !!l.partnerPublicId),
    safe: lines.some((l) => !!l.safePublicId),
    bank: lines.some((l) => !!l.bankAccountPublicId),
  };
}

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
    referenceLabel?: string;
    referenceValue?: string;
    reversedEntryLabel?: string;
    reversedEntryValue?: string;
    totalDebit: string;
    totalCredit: string;
    colAccountCode: string;
    colAccountName: string;
    colCostCenter: string;
    colCurrency: string;
    colExchangeRate: string;
    colPartner: string;
    colSafe: string;
    colBank: string;
    colDebit: string;
    colCredit: string;
    balanced: string;
  },
  formatLine: (line: JournalEntryDetailDto['lines'][number]) => JournalPrintLineColumns,
  totals: { debit: number; credit: number },
  lang: string,
  columnFlags: JournalPrintColumnFlags = journalPrintColumnFlags(detail),
): void {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const headCells = [
    `<th>${escapeHtml(labels.colAccountCode)}</th>`,
    `<th>${escapeHtml(labels.colAccountName)}</th>`,
    `<th>${escapeHtml(labels.colCostCenter)}</th>`,
  ];
  if (columnFlags.currency) {
    headCells.push(`<th>${escapeHtml(labels.colCurrency)}</th>`);
  }
  if (columnFlags.exchangeRate) {
    headCells.push(`<th>${escapeHtml(labels.colExchangeRate)}</th>`);
  }
  if (columnFlags.partner) {
    headCells.push(`<th>${escapeHtml(labels.colPartner)}</th>`);
  }
  if (columnFlags.safe) {
    headCells.push(`<th>${escapeHtml(labels.colSafe)}</th>`);
  }
  if (columnFlags.bank) {
    headCells.push(`<th>${escapeHtml(labels.colBank)}</th>`);
  }
  headCells.push(
    `<th>${escapeHtml(labels.colDebit)}</th>`,
    `<th>${escapeHtml(labels.colCredit)}</th>`,
  );

  const rows = detail.lines
    .map((line) => {
      const cols = formatLine(line);
      const cells = [
        `<td>${escapeHtml(cols.accountCode)}</td>`,
        `<td>${escapeHtml(cols.accountName)}</td>`,
        `<td>${escapeHtml(cols.costCenter)}</td>`,
      ];
      if (columnFlags.currency) {
        cells.push(`<td>${escapeHtml(cols.currency)}</td>`);
      }
      if (columnFlags.exchangeRate) {
        cells.push(`<td class="num">${escapeHtml(cols.exchangeRate)}</td>`);
      }
      if (columnFlags.partner) {
        cells.push(`<td>${escapeHtml(cols.partner)}</td>`);
      }
      if (columnFlags.safe) {
        cells.push(`<td>${escapeHtml(cols.safe)}</td>`);
      }
      if (columnFlags.bank) {
        cells.push(`<td>${escapeHtml(cols.bank)}</td>`);
      }
      cells.push(
        `<td class="num">${line.debit.toFixed(2)}</td>`,
        `<td class="num">${line.credit.toFixed(2)}</td>`,
      );
      return `<tr>${cells.join('')}</tr>`;
    })
    .join('');

  const extraMeta: string[] = [];
  if (labels.referenceLabel && labels.referenceValue) {
    extraMeta.push(
      `<dt>${escapeHtml(labels.referenceLabel)}</dt><dd>${escapeHtml(labels.referenceValue)}</dd>`,
    );
  }
  if (labels.reversedEntryLabel && labels.reversedEntryValue) {
    extraMeta.push(
      `<dt>${escapeHtml(labels.reversedEntryLabel)}</dt><dd>${escapeHtml(labels.reversedEntryValue)}</dd>`,
    );
  }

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
    ${extraMeta.join('')}
  </dl>
  <table>
    <thead><tr>${headCells.join('')}</tr></thead>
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
