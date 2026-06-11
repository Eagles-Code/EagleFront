import { environment } from '../../../environments/environment';
import type { PrintPreviewResponse } from './models/print-document.model';

const PRINT_DOCUMENT_STYLES = `
  * { box-sizing: border-box; }
  @page { size: A4; margin: 0; }
  body { margin: 0; padding: 0; font-family: system-ui, sans-serif; color: #111; }
  .print-preview-doc { background: #fff; padding: 0; width: 210mm; height: 297mm; max-height: 297mm; overflow: hidden; page-break-after: always; }
  .print-preview-doc:last-child { page-break-after: auto; }
  .print-page { display: flex; flex-direction: column; width: 210mm; height: 297mm; max-height: 297mm; overflow: hidden; line-height: 1.45; }
  .print-body { flex: 1 1 auto; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
  .print-body__content { flex: 1 1 auto; min-height: 0; overflow: hidden; padding: 10px; box-sizing: border-box; }
  .print-header { flex-shrink: 0; }
  .print-header--compact { margin-bottom: 0.35rem; }
  .report-title--compact { margin: 0; font-size: 0.92rem; font-weight: 600; }
  .print-footer { flex-shrink: 0; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; border-top: 1px solid #d0d5dd; padding-top: 0.5rem; font-size: 0.75rem; color: #555; }
  .header-brand-row { display: flex; align-items: center; justify-content: flex-start; gap: 1rem; margin: 0 0 0.65rem; padding: 0 0 0.5rem; border-bottom: 1px solid #d0d5dd; direction: ltr; }
  .header-brand-row__logo { display: flex; align-items: center; flex: 0 0 auto; max-width: 38%; line-height: 0; }
  .header-logo { display: block; max-width: 45mm; width: auto; height: auto; object-fit: contain; }
  .header-brand-row__company { flex: 0 1 auto; margin-left: auto; max-width: 58%; text-align: right; direction: rtl; }
  .company-name { font-weight: 700; font-size: 1.05rem; text-align: right; }
  .company-meta { margin-top: 0.15rem; font-size: 0.75rem; color: #555; text-align: right; }
  .report-title { margin: 0.35rem 0 0.25rem; font-size: 1.05rem; font-weight: 700; }
  .data-table { width: 100%; border-collapse: collapse; margin-top: 0.5rem; table-layout: fixed; }
  .data-table th, .data-table td { border: 1px solid #d0d5dd; padding: 0.4rem 0.5rem; vertical-align: middle; text-align: center; overflow: hidden; word-break: break-word; line-height: 1.25; }
  .data-table th[style*='text-align:right'], .data-table td[style*='text-align:right'] { text-align: right !important; }
  .data-table th { background: #f0f2f5; font-weight: 600; }
  .data-table tr.alt td { background: #fafbfc; }
  .data-table--footer-row { margin-top: 0; }
  .data-table--footer-row td { background: #e8f0fa; font-weight: 600; }
  .totals { margin-top: 0.85rem; margin-inline-start: auto; width: min(100%, 22rem); padding-top: 0.35rem; border-top: 1px solid #d0d5dd; }
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
`;

/** Rewrites relative API asset paths so preview images load from the API host. */
export function rewritePrintPreviewAssetUrls(html: string): string {
  const base = environment.apiBaseUrl.replace(/\/$/, '');
  return html.replace(/src="(\/[^"]+)"/g, (_match, path: string) => {
    if (/^https?:\/\//i.test(path)) {
      return `src="${path}"`;
    }
    return `src="${base}${path.startsWith('/') ? path : `/${path}`}"`;
  });
}

export function buildPrintablePreviewHtml(preview: PrintPreviewResponse, title: string): string {
  const dir = preview.direction ?? 'ltr';
  const pages = preview.pages
    .map(
      (page) =>
        `<div class="print-preview-doc" dir="${dir}">${rewritePrintPreviewAssetUrls(page.html)}</div>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${preview.locale ?? 'ar'}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>${PRINT_DOCUMENT_STYLES}</style>
</head>
<body>${pages}</body>
</html>`;
}

export function printHtmlDocument(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = (): void => {
    iframe.remove();
  };

  win.onafterprint = cleanup;
  setTimeout(() => {
    win.focus();
    win.print();
    setTimeout(cleanup, 60_000);
  }, 250);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
