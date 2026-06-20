/** Compact thermal receipt HTML: content-height only, footer directly after totals. */
export function optimizeThermalReceiptHtml(html: string): string {
  let result = html;

  const footerMatch = result.match(/<div class="print-footer"[^>]*>[\s\S]*?<\/div>/i);
  if (footerMatch) {
    const footer = footerMatch[0];
    result = result.replace(footerMatch[0], '');
    result = insertBeforePrintBodyContentClose(result, footer);
  }

  result = result
    .replace(/\bprint-page--anchored-footer\b/g, 'print-page--thermal-compact')
    .replace(/<div class="print-body__spacer"[^>]*>[\s\S]*?<\/div>/gi, '')
    .replace(
      /(<div class="print-page)(\s[^"]*)?(")/i,
      (_match, open, classes = '', close) => {
        const classAttr = `${open}${classes ?? ''}${close}`;
        return classAttr.includes('print-page--thermal-compact')
          ? classAttr
          : `${open}${classes ?? ''} print-page--thermal-compact${close}`;
      },
    );

  result = result.replace(
    /(<div class="print-page[^"]*"[^>]*?)style="([^"]*)"/gi,
    (_match, prefix: string, style: string) => {
      const cleaned = style
        .replace(/min-height:\s*[\d.]+mm\s*;?/gi, '')
        .replace(/height:\s*[\d.]+mm\s*;?/gi, '')
        .replace(/;\s*;/g, ';')
        .replace(/^;|;$/g, '')
        .trim();
      return cleaned ? `${prefix}style="${cleaned}"` : prefix;
    },
  );

  return result;
}

function insertBeforePrintBodyContentClose(html: string, insert: string): string {
  const marker = 'class="print-body__content"';
  const markerIdx = html.indexOf(marker);
  if (markerIdx < 0) {
    return html;
  }

  const openTagEnd = html.indexOf('>', markerIdx);
  if (openTagEnd < 0) {
    return html;
  }

  let depth = 1;
  let pos = openTagEnd + 1;
  while (pos < html.length && depth > 0) {
    const nextOpen = html.indexOf('<div', pos);
    const nextClose = html.indexOf('</div>', pos);
    if (nextClose < 0) {
      break;
    }
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1;
      pos = nextOpen + 4;
      continue;
    }
    depth -= 1;
    if (depth === 0) {
      return `${html.slice(0, nextClose)}${insert}${html.slice(nextClose)}`;
    }
    pos = nextClose + 6;
  }

  return html;
}
