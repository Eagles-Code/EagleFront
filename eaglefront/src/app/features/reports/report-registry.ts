export type ReportCategory =
  | 'sales'
  | 'purchases'
  | 'inventory'
  | 'partners'
  | 'treasury'
  | 'financial'
  | 'returns'
  | 'pos'
  | 'operations'
  | 'catalog';

export type ReportFilterId =
  | 'branch'
  | 'dateRange'
  | 'asOf'
  | 'warehouse'
  | 'currency'
  | 'partner'
  | 'category'
  | 'safe'
  | 'bankAccount'
  | 'top'
  | 'sortBy'
  | 'overdueOnly'
  | 'minDaysWithoutMovement'
  | 'sessionId'
  | 'groupBy'
  | 'productTerm'
  | 'serial'
  | 'rejectionDateRange';

export type ReportPermission = 'reports.view' | 'accounting.journal.view';

export interface ReportDefinition {
  key: string;
  category: ReportCategory;
  titleKey: string;
  endpoint?: string;
  filters: ReportFilterId[];
  permission?: ReportPermission;
  /** When set, hub links to an existing app route instead of the generic report page. */
  externalPath?: string;
  icon?: string;
  /** When set, the report table shows only these column ids, in this exact order. */
  columnOrder?: string[];
}

export const REPORT_CATEGORIES: readonly { id: ReportCategory; labelKey: string; icon: string }[] = [
  { id: 'sales', labelKey: 'reports.categories.sales', icon: 'point_of_sale' },
  { id: 'purchases', labelKey: 'reports.categories.purchases', icon: 'shopping_cart' },
  { id: 'inventory', labelKey: 'reports.categories.inventory', icon: 'inventory_2' },
  { id: 'partners', labelKey: 'reports.categories.partners', icon: 'groups' },
  { id: 'treasury', labelKey: 'reports.categories.treasury', icon: 'account_balance_wallet' },
  { id: 'financial', labelKey: 'reports.categories.financial', icon: 'analytics' },
  { id: 'returns', labelKey: 'reports.categories.returns', icon: 'keyboard_return' },
  { id: 'pos', labelKey: 'reports.categories.pos', icon: 'store' },
  { id: 'operations', labelKey: 'reports.categories.operations', icon: 'settings' },
  { id: 'catalog', labelKey: 'reports.categories.catalog', icon: 'category' },
];

export const OPERATIONAL_REPORTS: readonly ReportDefinition[] = [
  // Sales
  {
    key: 'summary',
    category: 'sales',
    titleKey: 'reports.items.salesSummary',
    endpoint: 'reports/sales/summary',
    filters: ['branch', 'dateRange', 'warehouse'],
    icon: 'summarize',
  },
  {
    key: 'by-product',
    category: 'sales',
    titleKey: 'reports.items.salesByProduct',
    endpoint: 'reports/sales/by-product',
    filters: ['branch', 'dateRange', 'warehouse'],
    icon: 'inventory',
  },
  {
    key: 'top-products',
    category: 'sales',
    titleKey: 'reports.items.salesTopProducts',
    endpoint: 'reports/sales/top-products',
    filters: ['branch', 'dateRange', 'warehouse', 'currency', 'top', 'sortBy'],
    icon: 'leaderboard',
  },
  {
    key: 'gross-profit',
    category: 'sales',
    titleKey: 'reports.items.salesGrossProfit',
    endpoint: 'reports/sales/gross-profit',
    filters: ['branch', 'dateRange', 'warehouse', 'currency'],
    icon: 'trending_up',
  },
  {
    key: 'by-user',
    category: 'sales',
    titleKey: 'reports.items.salesByUser',
    endpoint: 'reports/sales/by-user',
    filters: ['branch', 'dateRange', 'warehouse'],
    icon: 'person',
  },
  {
    key: 'serials',
    category: 'sales',
    titleKey: 'reports.items.salesSerials',
    endpoint: 'reports/sales/serials',
    filters: ['branch', 'dateRange', 'productTerm', 'serial'],
    columnOrder: ['invoiceDocumentNo', 'invoiceDate', 'productName', 'serialNo'],
    icon: 'qr_code',
  },
  {
    key: 'collections-summary',
    category: 'sales',
    titleKey: 'reports.items.salesCollectionsSummary',
    endpoint: 'reports/sales/collections-summary',
    filters: ['branch', 'dateRange'],
    icon: 'payments',
  },
  // Purchases
  {
    key: 'summary',
    category: 'purchases',
    titleKey: 'reports.items.purchaseSummary',
    endpoint: 'reports/purchases/summary',
    filters: ['branch', 'dateRange', 'warehouse'],
    icon: 'summarize',
  },
  {
    key: 'by-product',
    category: 'purchases',
    titleKey: 'reports.items.purchaseByProduct',
    endpoint: 'reports/purchases/by-product',
    filters: ['branch', 'dateRange', 'warehouse'],
    icon: 'inventory',
  },
  // Inventory
  {
    key: 'stock-summary',
    category: 'inventory',
    titleKey: 'reports.items.inventoryStockSummary',
    endpoint: 'reports/inventory/stock-summary',
    filters: ['branch', 'warehouse'],
    icon: 'warehouse',
  },
  {
    key: 'low-stock',
    category: 'inventory',
    titleKey: 'reports.items.inventoryLowStock',
    endpoint: 'reports/inventory/low-stock',
    filters: ['branch', 'warehouse'],
    icon: 'warning',
  },
  {
    key: 'product-turnover',
    category: 'inventory',
    titleKey: 'reports.items.inventoryProductTurnover',
    endpoint: 'reports/inventory/product-turnover',
    filters: ['branch', 'dateRange', 'warehouse', 'category'],
    icon: 'sync',
  },
  {
    key: 'transfers',
    category: 'inventory',
    titleKey: 'reports.items.inventoryTransfers',
    endpoint: 'reports/inventory/transfers',
    filters: ['branch', 'dateRange'],
    icon: 'swap_horiz',
  },
  {
    key: 'pending-transfer-receipt',
    category: 'inventory',
    titleKey: 'reports.items.inventoryPendingTransferReceipt',
    externalPath: '/app/inventory/pending-transfer-receipt',
    filters: [],
    icon: 'local_shipping',
  },
  {
    key: 'count-variance',
    category: 'inventory',
    titleKey: 'reports.items.inventoryCountVariance',
    endpoint: 'reports/inventory/count-variance',
    filters: ['branch', 'sessionId'],
    icon: 'fact_check',
  },
  {
    key: 'dead-stock',
    category: 'inventory',
    titleKey: 'reports.items.inventoryDeadStock',
    endpoint: 'reports/inventory/dead-stock',
    filters: ['branch', 'asOf', 'minDaysWithoutMovement', 'warehouse'],
    icon: 'block',
  },
  {
    key: 'valuation',
    category: 'inventory',
    titleKey: 'reports.items.inventoryValuation',
    endpoint: 'reports/inventory/valuation',
    filters: ['branch', 'warehouse'],
    icon: 'price_check',
  },
  {
    key: 'upcoming-expiry',
    category: 'inventory',
    titleKey: 'reports.items.inventoryUpcomingExpiry',
    endpoint: 'reports/inventory/upcoming-expiry',
    filters: ['branch', 'warehouse'],
    icon: 'event_busy',
  },
  // Partners
  {
    key: 'customer-balances',
    category: 'partners',
    titleKey: 'reports.items.partnerCustomerBalances',
    endpoint: 'reports/partners/customer-balances',
    filters: ['branch'],
    icon: 'account_balance',
  },
  {
    key: 'customer-statement',
    category: 'partners',
    titleKey: 'reports.items.partnerCustomerStatement',
    endpoint: 'reports/partners/customer-statement',
    filters: ['branch', 'partner', 'currency', 'dateRange'],
    icon: 'receipt_long',
  },
  {
    key: 'supplier-balances',
    category: 'partners',
    titleKey: 'reports.items.partnerSupplierBalances',
    endpoint: 'reports/partners/supplier-balances',
    filters: ['branch'],
    icon: 'account_balance',
  },
  {
    key: 'supplier-statement',
    category: 'partners',
    titleKey: 'reports.items.partnerSupplierStatement',
    endpoint: 'reports/partners/supplier-statement',
    filters: ['branch', 'partner', 'currency', 'dateRange'],
    icon: 'receipt_long',
  },
  {
    key: 'settlements',
    category: 'partners',
    titleKey: 'reports.items.partnerSettlements',
    endpoint: 'reports/partners/settlements',
    filters: ['branch', 'dateRange'],
    icon: 'handshake',
  },
  // Treasury
  {
    key: 'summary',
    category: 'treasury',
    titleKey: 'reports.items.treasurySummary',
    endpoint: 'reports/treasury/summary',
    filters: ['branch', 'dateRange'],
    icon: 'summarize',
  },
  {
    key: 'movement-detail',
    category: 'treasury',
    titleKey: 'reports.items.treasuryMovementDetail',
    endpoint: 'reports/treasury/movement-detail',
    filters: ['branch', 'dateRange'],
    icon: 'receipt',
  },
  {
    key: 'expenses-by-category',
    category: 'treasury',
    titleKey: 'reports.items.treasuryExpensesByCategory',
    endpoint: 'reports/treasury/expenses-by-category',
    filters: ['branch', 'dateRange'],
    icon: 'pie_chart',
  },
  {
    key: 'cash-position',
    category: 'treasury',
    titleKey: 'reports.items.treasuryCashPosition',
    endpoint: 'reports/treasury/cash-position',
    filters: ['branch', 'asOf'],
    icon: 'savings',
  },
  {
    key: 'account-ledger',
    category: 'treasury',
    titleKey: 'reports.items.treasuryAccountLedger',
    endpoint: 'reports/treasury/account-ledger',
    filters: ['branch', 'dateRange', 'safe', 'bankAccount'],
    icon: 'menu_book',
  },
  // Financial
  {
    key: 'profit-loss',
    category: 'financial',
    titleKey: 'reports.items.financialProfitLoss',
    endpoint: 'reports/profit-loss',
    filters: ['branch', 'dateRange'],
    permission: 'accounting.journal.view',
    icon: 'show_chart',
  },
  {
    key: 'receivables-aging',
    category: 'financial',
    titleKey: 'reports.items.financialReceivablesAging',
    endpoint: 'reports/receivables/aging',
    filters: ['branch', 'asOf'],
    icon: 'schedule',
  },
  {
    key: 'payables-aging',
    category: 'financial',
    titleKey: 'reports.items.financialPayablesAging',
    endpoint: 'reports/payables/aging',
    filters: ['branch', 'asOf'],
    icon: 'schedule',
  },
  {
    key: 'due-invoices',
    category: 'financial',
    titleKey: 'reports.items.financialDueInvoices',
    endpoint: 'reports/invoices/due',
    filters: ['branch', 'asOf', 'overdueOnly'],
    icon: 'event_busy',
  },
  {
    key: 'tax-summary',
    category: 'financial',
    titleKey: 'reports.items.financialTaxSummary',
    endpoint: 'reports/tax/summary',
    filters: ['branch', 'dateRange'],
    icon: 'percent',
  },
  // Returns
  {
    key: 'summary',
    category: 'returns',
    titleKey: 'reports.items.returnsSummary',
    endpoint: 'reports/returns/summary',
    filters: ['branch', 'dateRange', 'warehouse'],
    icon: 'summarize',
  },
  // POS
  {
    key: 'shift-summary',
    category: 'pos',
    titleKey: 'reports.items.posShiftSummary',
    endpoint: 'reports/pos/shift-summary',
    filters: ['branch', 'dateRange'],
    icon: 'schedule',
  },
  // Operations (external links + one report)
  {
    key: 'audit-log',
    category: 'operations',
    titleKey: 'reports.items.operationsAuditLog',
    externalPath: '/app/audit-log',
    filters: [],
    icon: 'history',
  },
  {
    key: 'approvals-pipeline',
    category: 'operations',
    titleKey: 'reports.items.operationsApprovalsPipeline',
    endpoint: 'reports/approvals/pipeline',
    filters: ['branch', 'rejectionDateRange'],
    icon: 'approval',
  },
  {
    key: 'notifications',
    category: 'operations',
    titleKey: 'reports.items.operationsNotifications',
    externalPath: '/app/notifications',
    filters: [],
    icon: 'notifications',
  },
  // Catalog
  {
    key: 'margin',
    category: 'catalog',
    titleKey: 'reports.items.catalogMargin',
    endpoint: 'reports/catalog/margin',
    filters: ['branch', 'dateRange', 'groupBy', 'warehouse'],
    icon: 'percent',
  },
];

export function findReportDefinition(category: string, key: string): ReportDefinition | undefined {
  return OPERATIONAL_REPORTS.find((r) => r.category === category && r.key === key);
}

/** Derive the description i18n key from the title key (`reports.items.x` -> `reports.desc.x`). */
export function reportDescKey(def: ReportDefinition): string {
  return def.titleKey.replace('.items.', '.desc.');
}

export function reportsForCategory(category: ReportCategory): ReportDefinition[] {
  return OPERATIONAL_REPORTS.filter((r) => r.category === category);
}

export function reportAppPath(category: string, key: string): string {
  return `/app/reports/${category}/${key}`;
}

export const REPORTS_ROUTE_BASE = 'reports';

export function reportsAppPath(suffix = ''): string {
  const base = `/app/${REPORTS_ROUTE_BASE}`;
  if (!suffix) {
    return base;
  }
  const path = suffix.startsWith('/') ? suffix.slice(1) : suffix;
  return `${base}/${path}`;
}
