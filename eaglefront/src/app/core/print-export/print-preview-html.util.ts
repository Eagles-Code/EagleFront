import { environment } from '../../../environments/environment';
import type { PrintPreviewResponse } from './models/print-document.model';
import {
  resolvePrintPreviewPageDimensions,
  type PrintPageDimensions,
} from './print-page-dimensions.util';
import { PRINT_PREVIEW_LAYOUT_STYLES, THERMAL_PRINT_LAYOUT_STYLES } from './print-preview-layout.styles';
import { optimizeThermalReceiptHtml } from './thermal-receipt-print.util';

function buildPrintDocumentStyles(dimensions: PrintPageDimensions): string {
  const pageSize =
    dimensions.isThermal
      ? `${dimensions.widthMm}mm auto`
      : 'A4';
  const docMinHeight = dimensions.isThermal ? 'auto' : `${dimensions.heightMm}mm`;

  const thermalStyles = dimensions.isThermal ? THERMAL_PRINT_LAYOUT_STYLES : '';

  return `
  * { box-sizing: border-box; }
  @page { size: ${pageSize}; margin: 0; }
  body { margin: 0; padding: 0; font-family: system-ui, sans-serif; color: #111; }
  .print-preview-doc {
    background: #fff;
    padding: 0;
    width: ${dimensions.widthMm}mm;
    min-height: ${docMinHeight};
    page-break-after: always;
  }
  .print-preview-doc:last-child { page-break-after: auto; }
  ${PRINT_PREVIEW_LAYOUT_STYLES}
  ${thermalStyles}
  @media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
`;
}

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

const UPLOADS_URL_IN_CELL =
  /(<td[^>]*>)\s*((?:https?:\/\/[^\s<]+)?\/uploads\/[^\s<]+)\s*(<\/td>)/gi;

/** Fallback: turn bare upload URLs inside table cells into product image tags. */
export function enhancePrintPreviewHtml(html: string): string {
    return html.replace(UPLOADS_URL_IN_CELL, (_match, open: string, url: string, close: string) => {
    const src = rewritePrintPreviewAssetUrls(`src="${url}"`).replace(/^src="/, '').replace(/"$/, '');
    const tdOpen = /class="/i.test(open) ? open : open.replace('<td', '<td class="cell-image"');
    return `${tdOpen}<img class="cell-product-image" src="${src}" alt="" />${close}`;
  });
}

export function preparePrintPreviewHtml(html: string, options?: { thermal?: boolean }): string {
  const prepared = enhancePrintPreviewHtml(rewritePrintPreviewAssetUrls(html));
  return options?.thermal ? optimizeThermalReceiptHtml(prepared) : prepared;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildClientNotesHtml(notes: string, locale: string): string {
  const label = locale === 'en' ? 'Quotation terms' : 'شروط العرض';
  const body = escapeHtml(notes).replace(/\r\n/g, '\n').replace(/\n/g, '<br />');
  return `<div class="notes"><strong>${escapeHtml(label)}:</strong> <div class="notes-body">${body}</div></div>`;
}

export function appendNotesToPreviewHtml(html: string, notes: string, locale: string): string {
  if (!notes.trim() || /class="notes"/i.test(html)) {
    return html;
  }

  const notesHtml = buildClientNotesHtml(notes, locale);
  const marker = '<div class="print-body__spacer"';
  if (html.includes(marker)) {
    return html.replace(marker, `${notesHtml}${marker}`);
  }

  const footerMarker = '<div class="print-footer">';
  if (html.includes(footerMarker)) {
    return html.replace(footerMarker, `${notesHtml}${footerMarker}`);
  }

  return `${html}${notesHtml}`;
}

export function buildPrintablePreviewHtml(preview: PrintPreviewResponse, title: string): string {
  const dir = preview.direction ?? 'ltr';
  const dimensions = resolvePrintPreviewPageDimensions(preview);
  const pages = preview.pages
    .map(
      (page) =>
        `<div class="print-preview-doc${dimensions.isThermal ? ' print-preview-doc--thermal' : ''}" dir="${dir}">${preparePrintPreviewHtml(page.html, { thermal: dimensions.isThermal })}</div>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="${preview.locale ?? 'ar'}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>${buildPrintDocumentStyles(dimensions)}</style>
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
