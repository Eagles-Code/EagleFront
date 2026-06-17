import type { PrintPreviewResponse } from './models/print-document.model';

export interface PrintPageDimensions {
  widthMm: number;
  heightMm: number;
  isThermal: boolean;
}

export const A4_PRINT_DIMENSIONS: PrintPageDimensions = {
  widthMm: 210,
  heightMm: 297,
  isThermal: false,
};

const THERMAL_WIDTH_THRESHOLD_MM = 120;

function parseMmFromCss(style: string, property: 'width' | 'height'): number | null {
  const match = style.match(new RegExp(`(?:^|;|\\s)${property}\\s*:\\s*([\\d.]+)mm`, 'i'));
  if (!match) {
    return null;
  }
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parseDimensionsFromStyle(style: string): Partial<PrintPageDimensions> {
  const widthMm = parseMmFromCss(style, 'width');
  const heightMm = parseMmFromCss(style, 'height');
  return {
    ...(widthMm != null ? { widthMm } : {}),
    ...(heightMm != null ? { heightMm } : {}),
  };
}

function parseDimensionsFromPageHtml(html: string): Partial<PrintPageDimensions> {
  const styleMatch = html.match(/class="print-page"[^>]*style="([^"]+)"/i);
  if (!styleMatch) {
    return {};
  }
  return parseDimensionsFromStyle(styleMatch[1]);
}

export function resolvePrintPreviewPageDimensions(
  preview: PrintPreviewResponse | null | undefined,
): PrintPageDimensions {
  if (!preview) {
    return A4_PRINT_DIMENSIONS;
  }

  const fromLayout = preview.layout?.pageStyle
    ? parseDimensionsFromStyle(preview.layout.pageStyle)
    : {};
  const fromPage = preview.pages[0]?.html ? parseDimensionsFromPageHtml(preview.pages[0].html) : {};

  const widthMm = fromLayout.widthMm ?? fromPage.widthMm ?? A4_PRINT_DIMENSIONS.widthMm;
  const heightMm = fromLayout.heightMm ?? fromPage.heightMm ?? A4_PRINT_DIMENSIONS.heightMm;
  const isThermal = widthMm < THERMAL_WIDTH_THRESHOLD_MM;

  return { widthMm, heightMm, isThermal };
}
