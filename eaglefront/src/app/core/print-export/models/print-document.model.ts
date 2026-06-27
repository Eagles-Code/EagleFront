export type PrintAlign = 'start' | 'center' | 'end';
export type PrintColumnFormat = 'text' | 'number' | 'currency' | 'date' | 'image';
export type PrintExportFormat = 'pdf' | 'excel' | 'csv';

export interface PrintFilterEntry {
  label: string;
  value: string;
}

export interface PrintColumnDefinition {
  key: string;
  header: string;
  align?: PrintAlign;
  width?: number | null;
  visible?: boolean;
  order?: number;
  format?: PrintColumnFormat;
  wrap?: boolean;
}

export interface PrintRow {
  cells: string[];
}

export interface PrintSummaryCard {
  label: string;
  value: string;
}

export interface PrintTotalLine {
  label: string;
  value: string;
  emphasize?: boolean;
}

export interface PrintSignatureBlock {
  label: string;
  subtitle?: string | null;
}

export interface PrintDocumentRequest {
  title: string;
  subtitle?: string | null;
  filters: PrintFilterEntry[];
  columns: PrintColumnDefinition[];
  rows: PrintRow[];
  footerRow?: PrintRow | null;
  summaryCards?: PrintSummaryCard[] | null;
  totals?: PrintTotalLine[] | null;
  notes?: string | null;
  supplementaryHtml?: string | null;
  signatures?: PrintSignatureBlock[] | null;
  templatePublicId?: string | null;
  documentKind?: string | null;
  locale: string;
  direction: 'rtl' | 'ltr';
}

export interface PrintPreviewPage {
  pageNumber: number;
  html: string;
}

export interface PrintPreviewLayout {
  pageStyle: string;
  tableStyle: string;
  headerHtml: string;
  footerContactHtml: string;
  showPageNumber: boolean;
  summaryHtml?: string | null;
  tableHeadHtml?: string | null;
  rowHtmls: string[];
  tableFooterRowHtml?: string | null;
  totalsHtml?: string | null;
  supplementaryHtml?: string | null;
  notesHtml?: string | null;
  signaturesHtml?: string | null;
  direction: string;
  locale: string;
}

export interface PrintPreviewResponse {
  pageCount: number;
  pages: PrintPreviewPage[];
  direction: string;
  locale: string;
  layout?: PrintPreviewLayout | null;
  layoutRaw?: Record<string, unknown> | null;
}

export interface PrintExportOptions {
  resourceCode: string;
  fileName: string;
  templatePublicId?: string | null;
  documentKind?: string | null;
}
