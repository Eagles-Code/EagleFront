import type { LocaleId } from '../../core/i18n/locale.util';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface PrintTableColumn {
  header: string;
  align?: 'start' | 'end';
}

export interface PrintTableRow {
  cells: string[];
}

export function openReportPrintWindow(options: {
  locale: LocaleId;
  title: string;
  subtitle?: string;
  columns: PrintTableColumn[];
  rows: PrintTableRow[];
  footerRow?: PrintTableRow;
}): void {
  const { locale, title, subtitle, columns, rows, footerRow } = options;
  const ths = columns
    .map(
      (c) =>
        `<th style="text-align:${c.align === 'end' ? 'end' : 'start'}">${escapeHtml(c.header)}</th>`,
    )
    .join('');
  const body = rows
    .map((row) => {
      const tds = row.cells
        .map((cell, i) => {
          const align = columns[i]?.align === 'end' ? 'end' : 'start';
          return `<td style="text-align:${align}">${escapeHtml(cell)}</td>`;
        })
        .join('');
      return `<tr>${tds}</tr>`;
    })
    .join('');
  const footer = footerRow
    ? `<tfoot><tr>${footerRow.cells
        .map((cell, i) => {
          const align = columns[i]?.align === 'end' ? 'end' : 'start';
          return `<td style="text-align:${align};font-weight:600">${escapeHtml(cell)}</td>`;
        })
        .join('')}</tr></tfoot>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="${locale === 'ar' ? 'ar' : 'en'}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 1.5rem; color: #111; }
    h1 { font-size: 1.25rem; margin: 0 0 0.25rem; }
    .meta { color: #555; margin-bottom: 1rem; font-size: 0.9rem; }
    table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    th, td { border: 1px solid #ccc; padding: 0.4rem 0.5rem; }
    th { background: #f0f0f0; }
    tfoot td { background: #e8eef5; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${subtitle ? `<p class="meta">${escapeHtml(subtitle)}</p>` : ''}
  <table>
    <thead><tr>${ths}</tr></thead>
    <tbody>${body}</tbody>
    ${footer}
  </table>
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

export function downloadCsv(filename: string, headers: string[], rows: string[][]): void {
  const escape = (v: string) => {
    const s = v.replace(/"/g, '""');
    return /[",\n]/.test(s) ? `"${s}"` : s;
  };
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
