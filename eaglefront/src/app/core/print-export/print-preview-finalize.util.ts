import type {
  PrintDocumentRequest,
  PrintPreviewLayout,
  PrintPreviewResponse,
  PrintRow,
} from './models/print-document.model';
import { paginatePrintPreviewLayout } from './print-preview-dynamic-paginator';
import {
  appendNotesToPreviewHtml,
  buildClientNotesHtml,
  preparePrintPreviewHtml,
} from './print-preview-html.util';
import { optimizeThermalReceiptHtml } from './thermal-receipt-print.util';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function visibleColumns(document: PrintDocumentRequest) {
  return [...document.columns]
    .filter((c) => c.visible !== false)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function cellAlignStyle(align: string | undefined): string {
  if (align === 'end') {
    return 'right';
  }
  if (align === 'start') {
    return 'left';
  }
  return 'center';
}

function isImageColumn(key: string, format: string | undefined): boolean {
  return key.toLowerCase() === 'image' || format === 'image';
}

function isUploadAssetPath(value: string): boolean {
  const v = value.trim();
  return v.startsWith('/uploads/') || (/^https?:\/\//i.test(v) && /\/uploads\//i.test(v));
}

const IMAGE_COLUMN_WIDTH_MM = 24;

function buildClientTableColumnWidthStyle(
  column: { key: string; format?: string; width?: number | null },
  columns: { key: string; format?: string; width?: number | null }[],
): string {
  if (isImageColumn(column.key, column.format)) {
    return `width:${IMAGE_COLUMN_WIDTH_MM}mm;max-width:${IMAGE_COLUMN_WIDTH_MM}mm;min-width:${IMAGE_COLUMN_WIDTH_MM}mm`;
  }

  const explicit = columns.reduce((sum, col) => {
    if (isImageColumn(col.key, col.format)) {
      return sum + IMAGE_COLUMN_WIDTH_MM;
    }
    return sum + (col.width != null && col.width > 0 ? col.width : 0);
  }, 0);

  if (column.width != null && column.width > 0) {
    return `width:${column.width}mm;max-width:${column.width}mm;min-width:${column.width}mm`;
  }

  const flexCount = columns.filter(
    (col) => !isImageColumn(col.key, col.format) && (col.width == null || col.width <= 0),
  ).length;
  if (flexCount <= 0) {
    return '';
  }
  const remaining = Math.max(10, 194 - explicit);
  const widthMm = remaining / flexCount;
  return `width:${widthMm}mm;max-width:${widthMm}mm;min-width:${widthMm}mm`;
}

function buildClientTableRowHtml(
  document: PrintDocumentRequest,
  row: PrintRow,
  rowIndex: number,
): string {
  const columns = visibleColumns(document);
  const alt = rowIndex % 2 === 1 ? ' class="alt"' : '';
  const cells = columns
    .map((col) => {
      const colIndex = document.columns.findIndex((c) => c.key === col.key);
      const value = colIndex >= 0 ? (row.cells[colIndex] ?? '') : '';
      const imageCol = isImageColumn(col.key, col.format);

      let inner: string;
      if (imageCol && value && value !== '—' && isUploadAssetPath(value)) {
        inner = `<img class="cell-product-image" src="${escapeHtml(value.trim())}" alt="" />`;
      } else {
        inner = escapeHtml(value);
      }

      if (imageCol) {
        return `<td class="cell-image" style="text-align:center;vertical-align:middle;padding:2px;width:24mm;max-width:24mm">${inner}</td>`;
      }

      return `<td style="text-align:${cellAlignStyle(col.align)};vertical-align:middle;word-break:break-word;line-height:1.25;box-sizing:border-box;${buildClientTableColumnWidthStyle(col, columns)}">${inner}</td>`;
    })
    .join('');

  return `<tr${alt}>${cells}</tr>`;
}

function composeHeaderHtml(raw: Record<string, unknown>): string {
  const parts = [
    raw['headerBrandHtml'] ?? raw['HeaderBrandHtml'],
    raw['titleBlockHtml'] ?? raw['TitleBlockHtml'],
    raw['filtersHtml'] ?? raw['FiltersHtml'],
    raw['headerHtml'] ?? raw['HeaderHtml'],
  ]
    .map((part) => (part == null ? '' : String(part)))
    .filter((part) => part.length > 0);

  return parts.join('');
}

function buildFallbackPreview(
  rawPreview: PrintPreviewResponse,
  document: PrintDocumentRequest,
  rawLayout?: Record<string, unknown> | null,
): PrintPreviewResponse {
  const layout = rawPreview.layout;
  if (!layout?.rowHtmls?.length) {
    return rawPreview;
  }

  const notes = document.notes?.trim() ?? '';
  const locale = document.locale ?? layout.locale ?? 'ar';
  const headerHtml = rawLayout ? composeHeaderHtml(rawLayout) : layout.headerHtml;

  const patchedLayout: PrintPreviewLayout = {
    ...layout,
    headerHtml: headerHtml || layout.headerHtml,
    direction: document.direction ?? layout.direction,
    locale: document.locale ?? layout.locale,
    rowHtmls: document.rows.map((row, index) => buildClientTableRowHtml(document, row, index)),
    notesHtml: notes ? layout.notesHtml ?? buildClientNotesHtml(notes, locale) : layout.notesHtml,
  };

  return paginatePrintPreviewLayout(patchedLayout);
}

/** Keep server HTML; only enhance assets/notes for preview and print. */
export function finalizePrintPreview(
  rawPreview: PrintPreviewResponse,
  document: PrintDocumentRequest,
  rawLayout?: Record<string, unknown> | null,
): PrintPreviewResponse {
  const notes = document.notes?.trim() ?? '';
  const locale = document.locale ?? rawPreview.locale ?? 'ar';
  const isThermal = document.documentKind === 'thermal-receipt';

  const base =
    rawPreview.pages.length > 0
      ? rawPreview
      : buildFallbackPreview(rawPreview, document, rawLayout);

  const lastIndex = Math.max(0, base.pages.length - 1);
  const pages = base.pages.map((page, index) => {
    let html = page.html;

    if (notes && index === lastIndex && !/class="notes"/i.test(html)) {
      html = appendNotesToPreviewHtml(html, notes, locale);
    }

    return {
      ...page,
      html: isThermal
        ? optimizeThermalReceiptHtml(preparePrintPreviewHtml(html, { thermal: true }))
        : preparePrintPreviewHtml(html),
    };
  });

  return {
    ...base,
    pageCount: pages.length,
    direction: rawPreview.direction || document.direction || base.direction,
    locale,
    pages,
  };
}
