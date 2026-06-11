import type {
  PrintPreviewResponse,
  PrintDocumentRequest,
} from '../models/print-document.model';
import type { PrintTemplateDetail, PrintTemplateListItem } from '../models/print-template.model';

function pick<T>(row: Record<string, unknown>, camel: string, pascal: string): T | undefined {
  return (row[camel] ?? row[pascal]) as T | undefined;
}

export function normalizePrintPreviewResponse(raw: unknown): PrintPreviewResponse {
  const r = raw as Record<string, unknown>;
  const pagesRaw = (pick<unknown[]>(r, 'pages', 'Pages') ?? []) as unknown[];
  return {
    pageCount: Number(pick(r, 'pageCount', 'PageCount') ?? pagesRaw.length),
    pages: pagesRaw.map((p) => {
      const page = p as Record<string, unknown>;
      return {
        pageNumber: Number(pick(page, 'pageNumber', 'PageNumber') ?? 1),
        html: String(pick(page, 'html', 'Html') ?? ''),
      };
    }),
    direction: String(pick(r, 'direction', 'Direction') ?? 'ltr'),
    locale: String(pick(r, 'locale', 'Locale') ?? 'ar'),
  };
}

export function normalizePrintTemplateListItem(raw: unknown): PrintTemplateListItem {
  const r = raw as Record<string, unknown>;
  return {
    publicId: String(pick(r, 'publicId', 'PublicId') ?? ''),
    name: String(pick(r, 'name', 'Name') ?? ''),
    code: String(pick(r, 'code', 'Code') ?? ''),
    documentKind: String(pick(r, 'documentKind', 'DocumentKind') ?? 'tabular'),
    isDefault: Boolean(pick(r, 'isDefault', 'IsDefault')),
    isSystem: Boolean(pick(r, 'isSystem', 'IsSystem')),
  };
}

export function normalizePrintTemplateDetail(raw: unknown): PrintTemplateDetail {
  const r = raw as Record<string, unknown>;
  const def = (pick<Record<string, unknown>>(r, 'definition', 'Definition') ?? {}) as Record<
    string,
    unknown
  >;
  return {
    publicId: String(pick(r, 'publicId', 'PublicId') ?? ''),
    name: String(pick(r, 'name', 'Name') ?? ''),
    code: String(pick(r, 'code', 'Code') ?? ''),
    documentKind: String(pick(r, 'documentKind', 'DocumentKind') ?? 'tabular'),
    isDefault: Boolean(pick(r, 'isDefault', 'IsDefault')),
    isSystem: Boolean(pick(r, 'isSystem', 'IsSystem')),
    definition: normalizeTemplateDefinition(def),
  };
}

function normalizeTemplateDefinition(def: Record<string, unknown>) {
  const page = (pick<Record<string, unknown>>(def, 'page', 'Page') ?? {}) as Record<string, unknown>;
  const header = (pick<Record<string, unknown>>(def, 'header', 'Header') ?? {}) as Record<
    string,
    unknown
  >;
  const footer = (pick<Record<string, unknown>>(def, 'footer', 'Footer') ?? {}) as Record<
    string,
    unknown
  >;
  const table = (pick<Record<string, unknown>>(def, 'table', 'Table') ?? {}) as Record<string, unknown>;
  const blocksRaw = (pick<unknown[]>(def, 'blocks', 'Blocks') ?? []) as unknown[];
  return {
    page: {
      size: String(pick(page, 'size', 'Size') ?? 'A4'),
      marginMm: Number(pick(page, 'marginMm', 'MarginMm') ?? 12),
      marginTopMm:
        pick(page, 'marginTopMm', 'MarginTopMm') === undefined || pick(page, 'marginTopMm', 'MarginTopMm') === null
          ? 4
          : Number(pick(page, 'marginTopMm', 'MarginTopMm')),
    },
    blocks: blocksRaw.map((b) => {
      const block = b as Record<string, unknown>;
      return {
        id: String(pick(block, 'id', 'Id') ?? ''),
        type: String(pick(block, 'type', 'Type') ?? ''),
        zone: (pick(block, 'zone', 'Zone') ?? 'body') as 'header' | 'body' | 'footer',
        order: Number(pick(block, 'order', 'Order') ?? 0),
        enabled: Boolean(pick(block, 'enabled', 'Enabled') ?? true),
      };
    }),
    header: {
      showLogo: Boolean(pick(header, 'showLogo', 'ShowLogo') ?? true),
      showCompanyName: Boolean(pick(header, 'showCompanyName', 'ShowCompanyName') ?? true),
      showTitle: Boolean(pick(header, 'showTitle', 'ShowTitle') ?? true),
      showDate: Boolean(pick(header, 'showDate', 'ShowDate') ?? true),
      showFilters: Boolean(pick(header, 'showFilters', 'ShowFilters') ?? true),
      logoMaxHeightMm: Number(pick(header, 'logoMaxHeightMm', 'LogoMaxHeightMm') ?? 18),
      companyAlign: (pick(header, 'companyAlign', 'CompanyAlign') === 'start' ? 'start' : 'end') as
        | 'start'
        | 'end',
    },
    footer: {
      showAddress: Boolean(pick(footer, 'showAddress', 'ShowAddress') ?? true),
      showPhone: Boolean(pick(footer, 'showPhone', 'ShowPhone') ?? true),
      showEmail: Boolean(pick(footer, 'showEmail', 'ShowEmail') ?? true),
      showWebsite: Boolean(pick(footer, 'showWebsite', 'ShowWebsite') ?? true),
      showPageNumber: Boolean(pick(footer, 'showPageNumber', 'ShowPageNumber') ?? true),
    },
    table: {
      fontSizePt: Number(pick(table, 'fontSizePt', 'FontSizePt') ?? 9),
      rowHeightPt: Number(pick(table, 'rowHeightPt', 'RowHeightPt') ?? 18),
      borders: Boolean(pick(table, 'borders', 'Borders') ?? true),
      alternateRows: Boolean(pick(table, 'alternateRows', 'AlternateRows') ?? true),
      headerRepeat: Boolean(pick(table, 'headerRepeat', 'HeaderRepeat') ?? true),
    },
  };
}

export function toApiPrintDocument(doc: PrintDocumentRequest): Record<string, unknown> {
  return {
    title: doc.title,
    subtitle: doc.subtitle ?? null,
    filters: doc.filters,
    columns: doc.columns.map((c, i) => ({
      key: c.key,
      header: c.header,
      align: c.align ?? 'center',
      width: c.width ?? null,
      visible: c.visible ?? true,
      order: c.order ?? i,
      format: c.format ?? 'text',
      wrap: c.wrap ?? true,
    })),
    rows: doc.rows,
    footerRow: doc.footerRow ?? null,
    summaryCards: doc.summaryCards ?? null,
    totals: doc.totals ?? null,
    notes: doc.notes ?? null,
    signatures: doc.signatures ?? null,
    templatePublicId: doc.templatePublicId ?? null,
    locale: doc.locale,
    direction: doc.direction,
  };
}
