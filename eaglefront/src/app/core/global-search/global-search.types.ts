export type GlobalSearchKind = 'page' | 'product' | 'partner' | 'salesInvoice' | 'purchaseInvoice';

export interface GlobalSearchHit {
  kind: GlobalSearchKind;
  id: string;
  title: string;
  subtitle?: string;
  route: string[];
  icon?: string;
  sectionKey: string;
}

export interface GlobalSearchSection {
  sectionKey: string;
  hits: GlobalSearchHit[];
}

export interface GlobalSearchResult {
  sections: GlobalSearchSection[];
}
