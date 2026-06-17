import type { PrintPreviewLayout, PrintPreviewResponse } from './models/print-document.model';
import { PRINT_PREVIEW_LAYOUT_STYLES } from './print-preview-layout.styles';
import { preparePrintPreviewHtml } from './print-preview-html.util';

const CONTENT_GAP_PX = 6;

interface PageSlice {
  rowIndices: number[];
  isFirstPage: boolean;
  isLastPage: boolean;
}

export function paginatePrintPreviewLayout(layout: PrintPreviewLayout): PrintPreviewResponse {
  if (typeof document === 'undefined') {
    return fallbackSinglePage(layout);
  }

  const prepared = prepareLayoutHtml(layout);
  const rowCount = prepared.rowHtmls.length;
  if (rowCount === 0) {
    return buildResponse(layout, [emptySlice()]);
  }

  const root = createMeasureRoot();
  try {
    const rowHeights = prepared.rowHtmls.map((rowHtml) =>
      measureRowHeight(root, prepared, rowHtml),
    );
    const summaryHeight = prepared.summaryHtml
      ? measureBlockInContent(root, prepared, prepared.summaryHtml)
      : 0;
    const theadHeight = prepared.tableHeadHtml
      ? measureTableHeadHeight(root, prepared)
      : 0;
    const trailingHeight = measureTrailingHeight(root, prepared);
    const contentBudget = measureContentBudget(root, prepared);

    const firstPageBudget = contentBudget - summaryHeight - theadHeight;
    const middlePageBudget = contentBudget - theadHeight;
    const lastPageBudget = contentBudget - theadHeight - trailingHeight;

    const slices = sliceRows(rowHeights, firstPageBudget, middlePageBudget, lastPageBudget);
    return buildResponse(prepared, slices);
  } finally {
    root.remove();
  }
}

function prepareLayoutHtml(layout: PrintPreviewLayout): PrintPreviewLayout {
  return {
    ...layout,
    headerHtml: preparePrintPreviewHtml(layout.headerHtml),
    rowHtmls: layout.rowHtmls.map((row) => preparePrintPreviewHtml(row)),
    summaryHtml: layout.summaryHtml ? preparePrintPreviewHtml(layout.summaryHtml) : null,
    tableFooterRowHtml: layout.tableFooterRowHtml
      ? preparePrintPreviewHtml(layout.tableFooterRowHtml)
      : null,
    totalsHtml: layout.totalsHtml ? preparePrintPreviewHtml(layout.totalsHtml) : null,
    notesHtml: layout.notesHtml ? preparePrintPreviewHtml(layout.notesHtml) : null,
    signaturesHtml: layout.signaturesHtml ? preparePrintPreviewHtml(layout.signaturesHtml) : null,
  };
}

function createMeasureRoot(): HTMLElement {
  const root = document.createElement('div');
  root.setAttribute('aria-hidden', 'true');
  root.style.cssText =
    'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;z-index:-1';
  const style = document.createElement('style');
  style.textContent = PRINT_PREVIEW_LAYOUT_STYLES;
  root.appendChild(style);
  document.body.appendChild(root);
  return root;
}

function buildPageShell(
  root: HTMLElement,
  layout: PrintPreviewLayout,
  contentHtml: string,
): HTMLElement {
  const page = document.createElement('div');
  page.className = 'print-page';
  page.setAttribute('dir', layout.direction);
  page.setAttribute('lang', layout.locale);
  page.setAttribute('style', layout.pageStyle);
  page.innerHTML = `
    ${layout.headerHtml}
    <div class="print-body">
      <div class="print-body__content">${contentHtml}</div>
    </div>
    <div class="print-footer">${layout.footerContactHtml}</div>
  `;
  root.appendChild(page);
  return page;
}

function measureContentBudget(root: HTMLElement, layout: PrintPreviewLayout): number {
  const page = buildPageShell(root, layout, '');
  const content = page.querySelector('.print-body__content') as HTMLElement;
  const height = content.clientHeight;
  page.remove();
  return Math.max(0, height);
}

function measureBlockInContent(
  root: HTMLElement,
  layout: PrintPreviewLayout,
  html: string,
): number {
  const page = buildPageShell(root, layout, html);
  const content = page.querySelector('.print-body__content') as HTMLElement;
  const height = content.scrollHeight;
  page.remove();
  return height + CONTENT_GAP_PX;
}

function measureTableHeadHeight(root: HTMLElement, layout: PrintPreviewLayout): number {
  const tableHtml = `<table class="data-table" style="${layout.tableStyle}">${layout.tableHeadHtml}<tbody></tbody></table>`;
  const page = buildPageShell(root, layout, tableHtml);
  const thead = page.querySelector('thead') as HTMLElement;
  const height = thead?.offsetHeight ?? 0;
  page.remove();
  return height + CONTENT_GAP_PX;
}

function measureRowHeight(
  root: HTMLElement,
  layout: PrintPreviewLayout,
  rowHtml: string,
): number {
  const tableHtml = `<table class="data-table" style="${layout.tableStyle}">${layout.tableHeadHtml ?? ''}<tbody>${rowHtml}</tbody></table>`;
  const page = buildPageShell(root, layout, tableHtml);
  const row = page.querySelector('tbody tr') as HTMLElement;
  const height = row?.offsetHeight ?? 0;
  page.remove();
  return Math.max(1, height);
}

function measureTrailingHeight(root: HTMLElement, layout: PrintPreviewLayout): number {
  const trailing = [
    layout.tableFooterRowHtml,
    layout.totalsHtml,
    layout.notesHtml,
    layout.signaturesHtml,
  ]
    .filter(Boolean)
    .join('');

  if (!trailing) {
    return 0;
  }

  return measureBlockInContent(root, layout, trailing);
}

function sliceRows(
  rowHeights: number[],
  firstPageBudget: number,
  middlePageBudget: number,
  lastPageBudget: number,
): PageSlice[] {
  const total = rowHeights.length;
  const slices: PageSlice[] = [];
  let index = 0;

  const sumHeights = (from: number, to: number): number =>
    rowHeights.slice(from, to).reduce((sum, h) => sum + h, 0);

  while (index < total) {
    const remainingHeight = sumHeights(index, total);
    if (remainingHeight <= lastPageBudget) {
      slices.push({
        rowIndices: range(index, total),
        isFirstPage: slices.length === 0,
        isLastPage: true,
      });
      break;
    }

    const budget = slices.length === 0 ? firstPageBudget : middlePageBudget;
    let used = 0;
    let count = 0;

    while (index + count < total) {
      const next = rowHeights[index + count];
      if (used + next > budget && count > 0) {
        break;
      }

      if (used + next > budget && count === 0) {
        count = 1;
        break;
      }

      used += next;
      count++;

      const after = index + count;
      if (after < total && sumHeights(after, total) <= lastPageBudget) {
        break;
      }
    }

    slices.push({
      rowIndices: range(index, index + count),
      isFirstPage: slices.length === 0,
      isLastPage: false,
    });
    index += count;
  }

  if (slices.length > 0) {
    slices[slices.length - 1].isLastPage = true;
    for (let i = 0; i < slices.length - 1; i++) {
      slices[i].isLastPage = false;
    }
  }

  return slices;
}

function range(from: number, to: number): number[] {
  const result: number[] = [];
  for (let i = from; i < to; i++) {
    result.push(i);
  }
  return result;
}

function emptySlice(): PageSlice {
  return { rowIndices: [], isFirstPage: true, isLastPage: true };
}

function assemblePageHtml(
  layout: PrintPreviewLayout,
  slice: PageSlice,
  pageNumber: number,
  pageCount: number,
): string {
  const rowHtml = slice.rowIndices.map((i) => layout.rowHtmls[i]).join('');
  const tableHtml = layout.tableHeadHtml
    ? `<table class="data-table" style="${layout.tableStyle}">${layout.tableHeadHtml}<tbody>${rowHtml}</tbody></table>`
    : '';

  const trailing = slice.isLastPage
    ? [
        layout.tableFooterRowHtml,
        layout.totalsHtml,
        layout.notesHtml,
        layout.signaturesHtml,
      ]
        .filter(Boolean)
        .join('')
    : '';

  const summary = slice.isFirstPage ? (layout.summaryHtml ?? '') : '';
  const pageNumberHtml = layout.showPageNumber
    ? `<div class="page-number">Page ${pageNumber} of ${pageCount}</div>`
    : '';
  return `
    <div class="print-page print-page--anchored-footer" dir="${layout.direction}" lang="${layout.locale}" style="${layout.pageStyle}">
      ${layout.headerHtml}
      <div class="print-body">
        <div class="print-body__content">
          ${summary}
          ${tableHtml}
          ${trailing}
        </div>
        <div class="print-body__spacer" aria-hidden="true"></div>
      </div>
      <div class="print-footer">
        ${layout.footerContactHtml}
        ${pageNumberHtml}
      </div>
    </div>
  `;
}

function buildResponse(layout: PrintPreviewLayout, slices: PageSlice[]): PrintPreviewResponse {
  const pageCount = Math.max(1, slices.length);
  const pages = slices.map((slice, index) => ({
    pageNumber: index + 1,
    html: assemblePageHtml(layout, slice, index + 1, pageCount),
  }));

  return {
    pageCount,
    pages,
    direction: layout.direction,
    locale: layout.locale,
    layout,
  };
}

function fallbackSinglePage(layout: PrintPreviewLayout): PrintPreviewResponse {
  const indices = layout.rowHtmls.map((_, i) => i);
  return buildResponse(layout, [
    {
      rowIndices: indices,
      isFirstPage: true,
      isLastPage: true,
    },
  ]);
}
