export interface PrintPageSettings {
  size: string;
  marginMm: number;
  marginTopMm?: number;
}

export interface PrintLayoutBlock {
  id: string;
  type: string;
  zone: 'header' | 'body' | 'footer';
  order: number;
  enabled: boolean;
}

export interface PrintHeaderSettings {
  showLogo: boolean;
  showCompanyName: boolean;
  showTitle: boolean;
  showDate: boolean;
  showFilters: boolean;
  logoMaxHeightMm?: number;
  companyAlign?: 'start' | 'end';
}

export interface PrintFooterSettings {
  showAddress: boolean;
  showPhone: boolean;
  showEmail: boolean;
  showWebsite: boolean;
  showPageNumber: boolean;
}

export interface PrintTableSettings {
  fontSizePt: number;
  rowHeightPt: number;
  borders: boolean;
  alternateRows: boolean;
  headerRepeat: boolean;
}

export interface PrintTemplateDefinition {
  page: PrintPageSettings;
  blocks: PrintLayoutBlock[];
  header: PrintHeaderSettings;
  footer: PrintFooterSettings;
  table: PrintTableSettings;
}

export interface PrintTemplateListItem {
  publicId: string;
  name: string;
  code: string;
  documentKind: string;
  isDefault: boolean;
  isSystem: boolean;
}

export interface PrintTemplateDetail {
  publicId: string;
  name: string;
  code: string;
  documentKind: string;
  isDefault: boolean;
  isSystem: boolean;
  definition: PrintTemplateDefinition;
}

export const PRINT_BLOCK_TYPES = [
  'Logo',
  'CompanyName',
  'Title',
  'Date',
  'Filters',
  'SummaryCards',
  'Table',
  'Totals',
  'Signature',
  'Notes',
  'FooterContact',
  'PageNumber',
] as const;

export type PrintBlockType = (typeof PRINT_BLOCK_TYPES)[number];
