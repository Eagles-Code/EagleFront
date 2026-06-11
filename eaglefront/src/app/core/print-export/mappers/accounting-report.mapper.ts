import type { LocaleId } from '../../i18n/locale.util';
import type { PrintColumnDefinition, PrintDocumentRequest, PrintRow, PrintTotalLine } from '../models/print-document.model';
import { mapTabularReportToDocument } from './tabular-report.mapper';

export function buildAccountingReportDocument(options: {
  title: string;
  subtitle?: string;
  filters?: { label: string; value: string }[];
  summaryCards?: { label: string; value: string }[];
  totals?: PrintTotalLine[];
  columns: { header: string; align?: 'start' | 'center' | 'end' }[];
  rows: string[][];
  footerRow?: string[];
  locale: LocaleId;
  fileName: string;
}): PrintDocumentRequest {
  const columnDefs: PrintColumnDefinition[] = options.columns.map((c, i) => ({
    key: `col-${i}`,
    header: c.header,
    align: c.align ?? 'center',
    order: i,
    visible: true,
  }));

  const rows: PrintRow[] = options.rows.map((cells) => ({ cells }));
  const footerRow = options.footerRow ? { cells: options.footerRow } : null;

  return mapTabularReportToDocument({
    title: options.title,
    subtitle: options.subtitle,
    filters: options.filters,
    summaryCards: options.summaryCards,
    totals: options.totals ?? null,
    columns: columnDefs,
    rows,
    footerRow,
    locale: options.locale,
  });
}
