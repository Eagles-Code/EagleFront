export type ReportTranslateFn = (key: string) => string;
export interface ReportTableSection {
  /** Raw API property key when extracted from an object payload. */
  key?: string;
  /** Localized title (already resolved) or empty for a single unnamed section. */
  title: string;
  rows: Record<string, unknown>[];
}

/** Column ids that should not be summed in footer rows. */
const NON_SUMMABLE_COLUMN_IDS = new Set([
  'runningbalance',
  'balance',
  'closingbalance',
  'openingbalance',
  'netbalance',
  'utilizationpercent',
  'variancepercent',
  'percent',
  'rate',
  'winrate',
  'depth',
  'order',
  'rowindex',
]);

/** Column ids that show the last row value in the footer instead of a sum. */
const FINAL_VALUE_COLUMN_IDS = new Set([
  'runningbalance',
  'balance',
  'closingbalance',
  'netbalance',
]);

const TOTALS_SECTION_KEY_PREFIXES = ['totals'] as const;

/** A resolved, display-ready column. */
export interface ReportColumn {
  /** Stable id (camelCase base name) used for label lookup. */
  id: string;
  /** Localized header label. */
  label: string;
  /** Actual row key to read the value from (locale-resolved). */
  sourceKey: string;
  /** Right-align + tabular numerals. */
  numeric: boolean;
}

const NESTED_ROW_LIST_KEYS = [
  'items',
  'Items',
  'lines',
  'Lines',
  'details',
  'Details',
  'entries',
  'Entries',
] as const;

const NESTED_COLUMN_KEY_SET = new Set(NESTED_ROW_LIST_KEYS.map((k) => k.toLowerCase()));

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2})?/;
const DATETIME_COLUMN_IDS = new Set(['openedat', 'closedat', 'transactiondate', 'postedat', 'createdat', 'updatedat']);
const OBJECT_STRING_RE = /^\[object Object\]/i;
const SAMPLE = 50;

function isKnownNestedColumnKey(key: string): boolean {
  return NESTED_COLUMN_KEY_SET.has(key.toLowerCase());
}

function readNestedArray(value: unknown): unknown[] | null {
  if (Array.isArray(value)) {
    return value;
  }
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    const values = o['$values'] ?? o['Values'];
    if (Array.isArray(values)) {
      return values;
    }
  }
  return null;
}

function nestedArraysFromRow(row: Record<string, unknown>): { key: string; items: unknown[] }[] {
  const found: { key: string; items: unknown[] }[] = [];
  for (const [key, value] of Object.entries(row)) {
    const arr = readNestedArray(value);
    if (arr && arr.length > 0) {
      found.push({ key, items: arr });
    }
  }
  return found;
}

/** Section (array property) labels by language. */
const SECTION_LABELS: Record<string, { ar: string; en: string }> = {
  lines: { ar: 'التفاصيل', en: 'Details' },
  items: { ar: 'العناصر', en: 'Items' },
  totalsByCurrency: { ar: 'الإجماليات حسب العملة', en: 'Totals by currency' },
  byCurrency: { ar: 'حسب العملة', en: 'By currency' },
  byCustomer: { ar: 'حسب العميل', en: 'By customer' },
  bySupplier: { ar: 'حسب المورد', en: 'By supplier' },
  byPaymentMethod: { ar: 'حسب طريقة الدفع', en: 'By payment method' },
  byStatus: { ar: 'حسب الحالة', en: 'By status' },
  byTransactionType: { ar: 'حسب نوع الحركة', en: 'By transaction type' },
  bySafe: { ar: 'حسب الخزينة', en: 'By safe' },
  byBank: { ar: 'حسب البنك', en: 'By bank' },
  byCreatedByUser: { ar: 'حسب منشئ الفاتورة', en: 'By creator' },
  bySalesPerson: { ar: 'حسب مندوب البيع', en: 'By salesperson' },
  byItemType: { ar: 'حسب نوع البند', en: 'By item type' },
  byReason: { ar: 'حسب السبب', en: 'By reason' },
  bySettlementType: { ar: 'حسب نوع التسوية', en: 'By settlement type' },
  byTypeAndPaymentMethod: { ar: 'حسب النوع وطريقة الدفع', en: 'By type & payment method' },
  byTreasuryAccount: { ar: 'حسب حساب الخزينة', en: 'By treasury account' },
  byDepartment: { ar: 'حسب القسم', en: 'By department' },
  totalsByWarehouse: { ar: 'الإجماليات حسب المستودع', en: 'Totals by warehouse' },
  totals: { ar: 'الإجماليات', en: 'Totals' },
  summary: { ar: 'الملخص', en: 'Summary' },
  transfers: { ar: 'التحويلات', en: 'Transfers' },
  sessions: { ar: 'الجلسات', en: 'Sessions' },
  shifts: { ar: 'الورديات', en: 'Shifts' },
  pending: { ar: 'قيد الموافقة', en: 'Pending' },
  recentRejections: { ar: 'مرفوضات حديثة', en: 'Recent rejections' },
  salesInvoices: { ar: 'فواتير المبيعات', en: 'Sales invoices' },
  purchaseInvoices: { ar: 'فواتير المشتريات', en: 'Purchase invoices' },
  notifications: { ar: 'الإشعارات', en: 'Notifications' },
};

/** Column header labels by normalized id, by language. */
const COLUMN_LABELS: Record<string, { ar: string; en: string }> = {
  // Names / codes
  name: { ar: 'الاسم', en: 'Name' },
  code: { ar: 'الكود', en: 'Code' },
  productName: { ar: 'المنتج', en: 'Product' },
  productCode: { ar: 'كود المنتج', en: 'Product code' },
  partnerName: { ar: 'الشريك', en: 'Partner' },
  partnerCode: { ar: 'كود الشريك', en: 'Partner code' },
  categoryName: { ar: 'التصنيف', en: 'Category' },
  categoryCode: { ar: 'كود التصنيف', en: 'Category code' },
  warehouseName: { ar: 'المستودع', en: 'Warehouse' },
  warehouseCode: { ar: 'كود المستودع', en: 'Warehouse code' },
  fromWarehouseCode: { ar: 'من مستودع', en: 'From warehouse' },
  toWarehouseCode: { ar: 'إلى مستودع', en: 'To warehouse' },
  departmentName: { ar: 'القسم', en: 'Department' },
  departmentCode: { ar: 'كود القسم', en: 'Department code' },
  variantName: { ar: 'المتغير', en: 'Variant' },
  variantCode: { ar: 'كود المتغير', en: 'Variant code' },
  currencyCode: { ar: 'العملة', en: 'Currency' },
  description: { ar: 'البيان', en: 'Description' },
  documentNo: { ar: 'رقم المستند', en: 'Document no.' },
  invoiceDocumentNo: { ar: 'رقم الفاتورة', en: 'Invoice no.' },
  serialNo: { ar: 'الرقم التسلسلي', en: 'Serial no.' },
  groupCode: { ar: 'كود المجموعة', en: 'Group code' },
  shiftCode: { ar: 'كود الوردية', en: 'Shift code' },
  safeCode: { ar: 'كود الخزينة', en: 'Safe code' },
  runCode: { ar: 'كود المسير', en: 'Run code' },
  contractNumber: { ar: 'رقم العقد', en: 'Contract no.' },
  employeeCode: { ar: 'كود الموظف', en: 'Employee code' },
  employeeName: { ar: 'الموظف', en: 'Employee' },
  taxRateCode: { ar: 'كود الضريبة', en: 'Tax code' },
  taxRateName: { ar: 'الضريبة', en: 'Tax' },
  accountCode: { ar: 'كود الحساب', en: 'Account code' },
  accountName: { ar: 'الحساب', en: 'Account' },
  accountType: { ar: 'نوع الحساب', en: 'Account type' },
  netAmount: { ar: 'الصافي', en: 'Net amount' },
  userName: { ar: 'المستخدم', en: 'User' },
  userDisplayName: { ar: 'المستخدم', en: 'User' },
  performedByUserName: { ar: 'بواسطة', en: 'Performed by' },
  branchName: { ar: 'الفرع', en: 'Branch' },
  reason: { ar: 'السبب', en: 'Reason' },
  reasonKey: { ar: 'السبب', en: 'Reason' },
  title: { ar: 'العنوان', en: 'Title' },
  insightHint: { ar: 'ملاحظة', en: 'Insight' },
  // Counts
  rank: { ar: 'الترتيب', en: 'Rank' },
  count: { ar: 'العدد', en: 'Count' },
  invoiceCount: { ar: 'عدد الفواتير', en: 'Invoices' },
  documentCount: { ar: 'عدد المستندات', en: 'Documents' },
  invoiceLineCount: { ar: 'عدد السطور', en: 'Lines' },
  lineCount: { ar: 'عدد السطور', en: 'Lines' },
  expenseCount: { ar: 'عدد المصروفات', en: 'Expenses' },
  paymentCount: { ar: 'عدد الدفعات', en: 'Payments' },
  requestCount: { ar: 'عدد الطلبات', en: 'Requests' },
  employeeCount: { ar: 'عدد الموظفين', en: 'Employees' },
  totalRecords: { ar: 'إجمالي السجلات', en: 'Total records' },
  salesInvoiceMovementCount: { ar: 'حركات الفواتير', en: 'Invoice movements' },
  treasuryMovementCount: { ar: 'حركات الخزينة', en: 'Treasury movements' },
  // Money / quantities
  amount: { ar: 'المبلغ', en: 'Amount' },
  totalAmount: { ar: 'الإجمالي', en: 'Total' },
  subTotal: { ar: 'الإجمالي قبل الخصم', en: 'Subtotal' },
  discountAmount: { ar: 'الخصم', en: 'Discount' },
  taxAmount: { ar: 'الضريبة', en: 'Tax' },
  netTotal: { ar: 'الصافي', en: 'Net total' },
  netLineTotal: { ar: 'صافي السطر', en: 'Net line total' },
  paidAmount: { ar: 'المدفوع', en: 'Paid' },
  remainingAmount: { ar: 'المتبقي', en: 'Remaining' },
  totalQty: { ar: 'إجمالي الكمية', en: 'Total qty' },
  totalBaseQty: { ar: 'إجمالي الكمية', en: 'Total qty' },
  onHandQty: { ar: 'الرصيد', en: 'On hand' },
  reservedQty: { ar: 'المحجوز', en: 'Reserved' },
  availableQty: { ar: 'المتاح', en: 'Available' },
  minStockQty: { ar: 'الحد الأدنى', en: 'Min stock' },
  reorderQty: { ar: 'حد إعادة الطلب', en: 'Reorder qty' },
  shortageQty: { ar: 'العجز', en: 'Shortage' },
  systemQty: { ar: 'كمية النظام', en: 'System qty' },
  countedQty: { ar: 'الكمية المجرودة', en: 'Counted qty' },
  differenceQty: { ar: 'فرق الكمية', en: 'Qty variance' },
  averageCost: { ar: 'متوسط التكلفة', en: 'Avg cost' },
  unitCostUsed: { ar: 'تكلفة الوحدة', en: 'Unit cost' },
  stockValue: { ar: 'قيمة المخزون', en: 'Stock value' },
  totalStockValue: { ar: 'إجمالي قيمة المخزون', en: 'Total stock value' },
  extendedValue: { ar: 'القيمة', en: 'Value' },
  totalValue: { ar: 'إجمالي القيمة', en: 'Total value' },
  inventoryValue: { ar: 'قيمة المخزون', en: 'Inventory value' },
  differenceValue: { ar: 'قيمة الفرق', en: 'Variance value' },
  totalDifferenceQty: { ar: 'إجمالي فرق الكمية', en: 'Total qty variance' },
  totalDifferenceBaseQty: { ar: 'إجمالي فرق الكمية (أساس)', en: 'Total base qty variance' },
  totalDifferenceValue: { ar: 'إجمالي قيمة الفرق', en: 'Total variance value' },
  stockValueAtAverageCost: { ar: 'القيمة بمتوسط التكلفة', en: 'Value at avg cost' },
  // Balances / aging
  openingBalance: { ar: 'رصيد افتتاحي', en: 'Opening balance' },
  closingBalance: { ar: 'رصيد ختامي', en: 'Closing balance' },
  openingBalanceEffect: { ar: 'أثر الرصيد الافتتاحي', en: 'Opening effect' },
  invoicesOutstanding: { ar: 'فواتير مستحقة', en: 'Outstanding invoices' },
  totalBalance: { ar: 'الرصيد', en: 'Balance' },
  netBalance: { ar: 'الرصيد', en: 'Net balance' },
  balance: { ar: 'الرصيد', en: 'Balance' },
  debit: { ar: 'مدين', en: 'Debit' },
  credit: { ar: 'دائن', en: 'Credit' },
  creditLimit: { ar: 'حد الائتمان', en: 'Credit limit' },
  currentNotYetDue: { ar: 'غير مستحق', en: 'Not yet due' },
  days1To30: { ar: '1-30 يوم', en: '1-30 days' },
  days31To60: { ar: '31-60 يوم', en: '31-60 days' },
  days61To90: { ar: '61-90 يوم', en: '61-90 days' },
  daysOver90: { ar: 'أكثر من 90 يوم', en: 'Over 90 days' },
  totalOutstanding: { ar: 'إجمالي المستحق', en: 'Total outstanding' },
  daysOverdue: { ar: 'أيام التأخير', en: 'Days overdue' },
  daysSinceLastMovement: { ar: 'أيام بدون حركة', en: 'Days idle' },
  // Profit / margin / tax
  salesRevenue: { ar: 'إيراد المبيعات', en: 'Sales revenue' },
  costOfGoodsSold: { ar: 'تكلفة المبيعات', en: 'COGS' },
  grossProfit: { ar: 'مجمل الربح', en: 'Gross profit' },
  grossMarginPercent: { ar: 'نسبة الهامش %', en: 'Margin %' },
  taxRateSnapshot: { ar: 'النسبة', en: 'Rate' },
  salesTaxAmount: { ar: 'ضريبة المبيعات', en: 'Sales tax' },
  purchaseTaxAmount: { ar: 'ضريبة المشتريات', en: 'Purchase tax' },
  // Treasury / shift
  openingBalanceShift: { ar: 'رصيد افتتاحي', en: 'Opening balance' },
  totalShiftTransactionAmount: { ar: 'إجمالي حركة الوردية', en: 'Shift total' },
  accountKind: { ar: 'نوع الحساب', en: 'Account kind' },
  transactionType: { ar: 'نوع الحركة', en: 'Transaction type' },
  paymentMethodType: { ar: 'طريقة الدفع', en: 'Payment method' },
  paymentMethod: { ar: 'طريقة الدفع', en: 'Payment method' },
  settlementType: { ar: 'نوع التسوية', en: 'Settlement type' },
  referenceKind: { ar: 'نوع المرجع', en: 'Reference' },
  documentKind: { ar: 'نوع المستند', en: 'Document kind' },
  referenceEntityType: { ar: 'نوع الكيان', en: 'Entity type' },
  actionType: { ar: 'العملية', en: 'Action' },
  entityName: { ar: 'الكيان', en: 'Entity' },
  stepNo: { ar: 'الخطوة', en: 'Step' },
  status: { ar: 'الحالة', en: 'Status' },
  type: { ar: 'النوع', en: 'Type' },
  priority: { ar: 'الأولوية', en: 'Priority' },
  // Dates
  transactionDate: { ar: 'التاريخ', en: 'Date' },
  invoiceDate: { ar: 'تاريخ الفاتورة', en: 'Invoice date' },
  dueDate: { ar: 'تاريخ الاستحقاق', en: 'Due date' },
  settlementDate: { ar: 'تاريخ التسوية', en: 'Settlement date' },
  transferDate: { ar: 'تاريخ التحويل', en: 'Transfer date' },
  countDate: { ar: 'تاريخ الجرد', en: 'Count date' },
  documentDate: { ar: 'تاريخ المستند', en: 'Document date' },
  createdAt: { ar: 'أنشئ في', en: 'Created at' },
  occurredAt: { ar: 'التاريخ', en: 'Date' },
  actionAt: { ar: 'وقت الإجراء', en: 'Action at' },
  openedAt: { ar: 'فتحت في', en: 'Opened at' },
  closedAt: { ar: 'أغلقت في', en: 'Closed at' },
  lastMovementAt: { ar: 'آخر حركة', en: 'Last movement' },
  startDate: { ar: 'تاريخ البداية', en: 'Start date' },
  endDate: { ar: 'تاريخ النهاية', en: 'End date' },
  // Inventory turnover / insights
  trackInventory: { ar: 'تتبع المخزون', en: 'Track inventory' },
  qtySoldInPeriod: { ar: 'الكمية المباعة في الفترة', en: 'Qty sold in period' },
  salesRevenueInPeriod: { ar: 'إيراد المبيعات في الفترة', en: 'Sales revenue in period' },
  costOfGoodsSoldInPeriod: { ar: 'تكلفة المبيعات في الفترة', en: 'COGS in period' },
  avgDailySalesQty: { ar: 'متوسط المبيعات اليومي', en: 'Avg daily sales qty' },
  daysOfCover: { ar: 'أيام التغطية', en: 'Days of cover' },
  qtyTurnoverRatioPeriod: { ar: 'نسبة دوران الكمية', en: 'Qty turnover ratio' },
  annualizedValueTurnover: { ar: 'دوران القيمة السنوي', en: 'Annualized value turnover' },
  insight: { ar: 'مؤشر', en: 'Insight' },
};

/** Inventory / catalog report insight enum labels (API sends PascalCase values). */
const INSIGHT_VALUE_LABELS: Record<string, { ar: string; en: string }> = {
  deadOrSlowStock: { ar: 'مخزون راكد / بطيء', en: 'Dead or slow stock' },
  overstocked: { ar: 'فائض مخزون', en: 'Overstocked' },
  lowStock: { ar: 'مخزون منخفض', en: 'Low stock' },
  healthy: { ar: 'متوازن', en: 'Healthy' },
  fastMoving: { ar: 'حركة سريعة', en: 'Fast moving' },
  normal: { ar: 'طبيعي', en: 'Normal' },
  reorderSuggested: { ar: 'يُقترح إعادة الطلب', en: 'Reorder suggested' },
  noMovement: { ar: 'بدون حركة', en: 'No movement' },
};

function sampleRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.slice(0, SAMPLE);
}

function orderedKeys(rows: Record<string, unknown>[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const row of sampleRows(rows)) {
    for (const k of Object.keys(row)) {
      if (!seen.has(k)) {
        seen.add(k);
        ordered.push(k);
      }
    }
  }
  return ordered;
}

function isGuidColumn(key: string, rows: Record<string, unknown>[]): boolean {
  let sawValue = false;
  for (const row of sampleRows(rows)) {
    const v = row[key];
    if (v === null || v === undefined || v === '') {
      continue;
    }
    sawValue = true;
    if (typeof v !== 'string' || !GUID_RE.test(v)) {
      return false;
    }
  }
  return sawValue;
}

function isEmptyColumn(key: string, rows: Record<string, unknown>[]): boolean {
  for (const row of sampleRows(rows)) {
    const v = row[key];
    if (v !== null && v !== undefined && v !== '') {
      return false;
    }
  }
  return true;
}

function isNumericColumn(key: string, rows: Record<string, unknown>[]): boolean {
  let sawNumber = false;
  for (const row of sampleRows(rows)) {
    const v = row[key];
    if (v === null || v === undefined) {
      continue;
    }
    if (typeof v === 'number') {
      sawNumber = true;
      continue;
    }
    return false;
  }
  return sawNumber;
}

function isNestedValueColumn(key: string, rows: Record<string, unknown>[]): boolean {
  for (const row of sampleRows(rows)) {
    const v = row[key];
    if (v === null || v === undefined || v === '') {
      continue;
    }
    if (readNestedArray(v)) {
      return true;
    }
    if (typeof v === 'object') {
      return true;
    }
  }
  return false;
}

function isHiddenKey(key: string, rows: Record<string, unknown>[]): boolean {
  if (isKnownNestedColumnKey(key)) {
    return true;
  }
  const l = key.toLowerCase();
  if (l === 'id' || l.endsWith('publicid') || l.endsWith('entityid') || l === 'referenceentityid') {
    return true;
  }
  if (isEmptyColumn(key, rows)) {
    return true;
  }
  if (isGuidColumn(key, rows)) {
    return true;
  }
  if (isNestedValueColumn(key, rows)) {
    return true;
  }
  return false;
}

function lowerFirst(s: string): string {
  return s.length > 0 ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

/** API columns may be PascalCase; label maps use camelCase ids. */
function normalizeColumnId(key: string): string {
  if (!key) {
    return key;
  }
  return key.charAt(0) === key.charAt(0).toLowerCase() ? key : lowerFirst(key);
}

function insightValueLabel(value: string, lang: string, translate?: ReportTranslateFn): string | null {
  const id = normalizeColumnId(value);
  if (translate) {
    const key = `reports.insightValues.${id}`;
    const translated = translate(key);
    if (translated !== key) {
      return translated;
    }
  }
  const entry = INSIGHT_VALUE_LABELS[id];
  if (entry) {
    return lang === 'ar' ? entry.ar : entry.en;
  }
  return null;
}

function localeBase(key: string): string | null {
  if (key.length > 2) {
    const suffix = key.slice(-2);
    if (suffix === 'Ar' || suffix === 'En') {
      return key.slice(0, -2);
    }
  }
  return null;
}

function humanize(id: string): string {
  const spaced = id
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim();
  return spaced.length > 0 ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : id;
}

function columnLabel(id: string, lang: string, translate?: ReportTranslateFn): string {
  const normalizedId = normalizeColumnId(id);
  if (translate) {
    const key = `reports.columns.${normalizedId}`;
    const translated = translate(key);
    if (translated !== key) {
      return translated;
    }
  }
  const entry = COLUMN_LABELS[normalizedId];
  if (entry) {
    return lang === 'ar' ? entry.ar : entry.en;
  }
  return humanize(normalizedId);
}

function sectionLabel(key: string, lang: string, translate?: ReportTranslateFn): string {
  const normalizedKey = normalizeColumnId(key);
  if (translate) {
    const i18nKey = `reports.sections.${normalizedKey}`;
    const translated = translate(i18nKey);
    if (translated !== i18nKey) {
      return translated;
    }
  }
  const entry = SECTION_LABELS[normalizedKey];
  if (entry) {
    return lang === 'ar' ? entry.ar : entry.en;
  }
  return humanize(normalizedKey);
}

/**
 * Reorders / whitelists columns by a list of column ids. Only columns whose id
 * is present in `order` are kept, in the given order.
 */
function applyColumnOrder(columns: ReportColumn[], order: string[]): ReportColumn[] {
  const byId = new Map(columns.map((c) => [c.id, c]));
  const ordered: ReportColumn[] = [];
  for (const id of order) {
    const col = byId.get(id);
    if (col) {
      ordered.push(col);
    }
  }
  return ordered;
}

export function getReportColumns(
  rows: Record<string, unknown>[],
  lang: string,
  order?: readonly string[],
  translate?: ReportTranslateFn,
): ReportColumn[] {
  if (rows.length === 0) {
    return [];
  }
  const keys = orderedKeys(rows);
  const keySet = new Set(keys);
  const consumed = new Set<string>();
  const columns: ReportColumn[] = [];

  for (const key of keys) {
    if (consumed.has(key) || isHiddenKey(key, rows)) {
      continue;
    }
    const base = localeBase(key);
    if (base !== null) {
      const arKey = `${base}Ar`;
      const enKey = `${base}En`;
      consumed.add(arKey);
      consumed.add(enKey);
      const arUsable = keySet.has(arKey) && !isEmptyColumn(arKey, rows);
      const enUsable = keySet.has(enKey) && !isEmptyColumn(enKey, rows);
      if (!arUsable && !enUsable) {
        continue;
      }
      const sourceKey =
        lang === 'ar' ? (arUsable ? arKey : enKey) : enUsable ? enKey : arKey;
      const id = lowerFirst(base);
      columns.push({ id, label: columnLabel(id, lang, translate), sourceKey, numeric: false });
      continue;
    }
    columns.push({
      id: normalizeColumnId(key),
      label: columnLabel(key, lang, translate),
      sourceKey: key,
      numeric: isNumericColumn(key, rows),
    });
  }
  return order && order.length > 0
    ? applyColumnOrder(columns, [...order]).filter((c) => !isKnownNestedColumnKey(c.sourceKey))
    : columns.filter((c) => !isKnownNestedColumnKey(c.sourceKey));
}

function rowsFromArray(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v)) {
    return [];
  }
  return v.map((row) => (row && typeof row === 'object' ? (row as Record<string, unknown>) : {}));
}

function isScalarLeaf(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  );
}

function extractScalarSummary(raw: Record<string, unknown>): Record<string, unknown>[] {
  const summary: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (isScalarLeaf(value)) {
      summary[key] = value;
    }
  }
  return Object.keys(summary).length > 0 ? [summary] : [];
}

function extractNestedDetailSections(
  rows: Record<string, unknown>[],
  lang: string,
  translate?: ReportTranslateFn,
): ReportTableSection[] {
  const nestedRows: Record<string, unknown>[] = [];
  let titleKey = 'items';

  for (const row of rows) {
    for (const nested of nestedArraysFromRow(row)) {
      titleKey = nested.key;
      for (const item of nested.items) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          nestedRows.push(item as Record<string, unknown>);
        }
      }
    }
  }

  if (nestedRows.length > 0) {
    return [
      {
        title: sectionLabel(normalizeColumnId(titleKey), lang, translate),
        rows: nestedRows,
      },
    ];
  }
  return [];
}

function appendNestedDetailSections(
  sections: ReportTableSection[],
  lang: string,
  translate?: ReportTranslateFn,
): ReportTableSection[] {
  const allRows = sections.flatMap((s) => s.rows);
  const nested = extractNestedDetailSections(allRows, lang, translate);
  return nested.length > 0 ? sortReportSections([...sections, ...nested]) : sortReportSections(sections);
}

function readNumericValue(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.replace(/,/g, ''));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function isTotalsSectionKey(key: string | undefined): boolean {
  if (!key) {
    return false;
  }
  const normalized = normalizeColumnId(key);
  if (normalized.startsWith('totals') || normalized.startsWith('totalby')) {
    return true;
  }
  return TOTALS_SECTION_KEY_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(prefix),
  );
}

export function isTotalsSection(section: ReportTableSection): boolean {
  return isTotalsSectionKey(section.key);
}

/** Detail sections first; API totals/summary sections last. */
export function sortReportSections(sections: ReportTableSection[]): ReportTableSection[] {
  if (sections.length <= 1) {
    return sections;
  }
  const detail: ReportTableSection[] = [];
  const totals: ReportTableSection[] = [];
  for (const section of sections) {
    if (isTotalsSection(section)) {
      totals.push(section);
    } else {
      detail.push(section);
    }
  }
  return [...detail, ...totals];
}

export function computeColumnTotals(
  rows: Record<string, unknown>[],
  columns: ReportColumn[],
): Record<string, number | null> {
  const totals: Record<string, number | null> = {};
  if (rows.length === 0) {
    return totals;
  }
  for (const col of columns) {
    const id = normalizeColumnId(col.id);
    if (!col.numeric || NON_SUMMABLE_COLUMN_IDS.has(id)) {
      if (FINAL_VALUE_COLUMN_IDS.has(id)) {
        const last = rows[rows.length - 1]?.[col.sourceKey];
        totals[col.id] = readNumericValue(last);
      } else {
        totals[col.id] = null;
      }
      continue;
    }
    let sum = 0;
    let hasValue = false;
    for (const row of rows) {
      const n = readNumericValue(row[col.sourceKey]);
      if (n !== null) {
        sum += n;
        hasValue = true;
      }
    }
    totals[col.id] = hasValue ? sum : null;
  }
  return totals;
}

export function sectionHasSummableFooter(
  section: ReportTableSection,
  columns: ReportColumn[],
): boolean {
  if (isTotalsSection(section) || section.rows.length === 0) {
    return false;
  }
  const totals = computeColumnTotals(section.rows, columns);
  return Object.values(totals).some((v) => v !== null);
}

export function extractReportSections(
  raw: unknown,
  lang: string,
  translate?: ReportTranslateFn,
): ReportTableSection[] {
  if (Array.isArray(raw)) {
    const rows = rowsFromArray(raw);
    if (rows.length === 0) {
      return [];
    }
    return sortReportSections(appendNestedDetailSections([{ title: '', rows }], lang, translate));
  }
  if (!raw || typeof raw !== 'object') {
    return [];
  }

  const obj = raw as Record<string, unknown>;
  const sections: ReportTableSection[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const rows = rowsFromArray(value);
    if (rows.length > 0) {
      sections.push({ key, title: sectionLabel(key, lang, translate), rows });
    }
  }

  if (sections.length === 1) {
    return sortReportSections(
      appendNestedDetailSections([{ title: '', rows: sections[0].rows, key: sections[0].key }], lang, translate),
    );
  }
  if (sections.length > 1) {
    return appendNestedDetailSections(sections, lang, translate);
  }

  const summary = extractScalarSummary(obj);
  return summary.length > 0
    ? sortReportSections(appendNestedDetailSections([{ title: '', rows: summary }], lang, translate))
    : [];
}

export function formatReportCell(
  value: unknown,
  lang: string,
  translate?: ReportTranslateFn,
  columnId?: string,
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (typeof value === 'number') {
    const fractionDigits = Number.isInteger(value) ? 0 : 2;
    return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ar-EG', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: 2,
    }).format(value);
  }
  if (typeof value === 'boolean') {
    return value ? '✓' : '—';
  }
  if (Array.isArray(value)) {
    return '—';
  }
  if (typeof value === 'string') {
    if (OBJECT_STRING_RE.test(value)) {
      return '—';
    }
    if (columnId && normalizeColumnId(columnId) === 'insight') {
      const insightLabel = insightValueLabel(value, lang, translate);
      if (insightLabel) {
        return insightLabel;
      }
    }
    if (ISO_DATE_RE.test(value)) {
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) {
        const showTime =
          columnId !== undefined && DATETIME_COLUMN_IDS.has(normalizeColumnId(columnId));
        return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-EG', {
          dateStyle: 'short',
          ...(showTime ? { timeStyle: 'short' as const } : {}),
        }).format(d);
      }
    }
  }
  if (typeof value === 'object') {
    if (readNestedArray(value)) {
      return '—';
    }
    return '—';
  }
  return String(value);
}
