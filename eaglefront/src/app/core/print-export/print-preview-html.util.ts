import { environment } from '../../../environments/environment';
import type { PrintPreviewResponse } from './models/print-document.model';
import { PRINT_PREVIEW_LAYOUT_STYLES } from './print-preview-layout.styles';

const PRINT_DOCUMENT_STYLES = `
  * { box-sizing: border-box; }
  @page { size: A4; margin: 0; }
  body { margin: 0; padding: 0; font-family: system-ui, sans-serif; color: #111; }
  .print-preview-doc { background: #fff; padding: 0; width: 210mm; height: 297mm; max-height: 297mm; overflow: hidden; page-break-after: always; }
  .print-preview-doc:last-child { page-break-after: auto; }
  ${PRINT_PREVIEW_LAYOUT_STYLES}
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
