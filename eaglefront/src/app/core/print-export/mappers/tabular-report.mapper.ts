import type { LocaleId } from '../../i18n/locale.util';
import type {
  PrintColumnDefinition,
  PrintDocumentRequest,
  PrintFilterEntry,
  PrintRow,
  PrintSignatureBlock,
  PrintSummaryCard,
  PrintTotalLine,
} from '../models/print-document.model';

export interface TabularReportMapperInput {
  title: string;
  subtitle?: string | null;
  filters?: PrintFilterEntry[];
  summaryCards?: PrintSummaryCard[] | null;
  columns: PrintColumnDefinition[];
  rows: PrintRow[];
  footerRow?: PrintRow | null;
  totals?: PrintTotalLine[] | null;
  signatures?: PrintSignatureBlock[] | null;
  locale: LocaleId;
  direction?: 'ltr' | 'rtl';
  templatePublicId?: string | null;
  documentKind?: string | null;
}

export function mapTabularReportToDocument(input: TabularReportMapperInput): PrintDocumentRequest {
  const locale = input.locale;
  return {
    title: input.title,
    subtitle: input.subtitle ?? null,
    filters: input.filters ?? [],
    columns: input.columns.map((c, i) => ({
      key: c.key || `col-${i}`,
      header: c.header,
      align: c.align ?? 'center',
      width: c.width ?? null,
      visible: c.visible ?? true,
      order: c.order ?? i,
      format: c.format ?? 'text',
      wrap: c.wrap ?? true,
    })),
    rows: input.rows,
    footerRow: input.footerRow ?? null,
    summaryCards: input.summaryCards ?? null,
    totals: input.totals ?? null,
    signatures: input.signatures ?? null,
    locale,
    direction: input.direction ?? (locale === 'en' ? 'ltr' : 'rtl'),
    templatePublicId: input.templatePublicId ?? null,
    documentKind: input.documentKind ?? null,
  };
}
