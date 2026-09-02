import type { LocaleId } from '../i18n/locale.util';

/** Matches Eagle API permission codes: `Module.Entity.Action` (see docs/01 Auth-Identity). */
export const PERMISSION_ACTIONS = ['View', 'Edit', 'Create', 'Delete', 'Approve', 'Print', 'Export'] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const PERMISSION_ACTION_LABELS: readonly { ar: string; en: string }[] = [
  { ar: 'عرض', en: 'View' },
  { ar: 'تعديل', en: 'Edit' },
  { ar: 'إنشاء', en: 'Create' },
  { ar: 'حذف', en: 'Delete' },
  { ar: 'اعتماد', en: 'Approve' },
  { ar: 'طباعة', en: 'Print' },
  { ar: 'تصدير', en: 'Export' },
];

export interface ResourcePermissionDefinition {
  /** Lowercase dotted resource key from domain model, e.g. `core.dashboard`. */
  resourceCode: string;
  /** Grouping key (English) — UI label via `rolePermissions.modules.*` i18n. */
  moduleKey: string;
  nameAr: string;
  nameEn: string;
}

/**
 * Static catalog for role permission matrix UI (Ar/En labels).
 * API codes are derived via {@link buildEaglePermissionCode}.
 */
export const PERMISSION_RESOURCE_CATALOG: readonly ResourcePermissionDefinition[] = [
  { resourceCode: 'core.dashboard', moduleKey: 'Core', nameAr: 'لوحة التحكم', nameEn: 'Dashboard' },
  { resourceCode: 'core.organization', moduleKey: 'Core', nameAr: 'المنشآت', nameEn: 'Organizations' },
  { resourceCode: 'core.branch', moduleKey: 'Core', nameAr: 'الفروع', nameEn: 'Branches' },
  { resourceCode: 'core.warehouse', moduleKey: 'Core', nameAr: 'المخازن', nameEn: 'Warehouses' },
  {
    resourceCode: 'core.warehouse-responsibility',
    moduleKey: 'Core',
    nameAr: 'مسؤوليات المخازن',
    nameEn: 'Warehouse responsibilities',
  },
  { resourceCode: 'core.user', moduleKey: 'Core', nameAr: 'المستخدمون', nameEn: 'Users' },
  { resourceCode: 'core.role', moduleKey: 'Core', nameAr: 'الأدوار والصلاحيات', nameEn: 'Roles & permissions' },
  {
    resourceCode: 'core.currency',
    moduleKey: 'Core',
    nameAr: 'العملات وأسعار الصرف',
    nameEn: 'Currencies & exchange rates',
  },
  { resourceCode: 'core.tax', moduleKey: 'Core', nameAr: 'إدارة الضرائب', nameEn: 'Tax rates' },
  {
    resourceCode: 'core.sequence',
    moduleKey: 'Core',
    nameAr: 'التسلسلات والترقيم',
    nameEn: 'Sequences & numbering',
  },
  { resourceCode: 'core.settings', moduleKey: 'Core', nameAr: 'إعدادات النظام', nameEn: 'System settings' },
  {
    resourceCode: 'core.partner-access',
    moduleKey: 'Core',
    nameAr: 'صلاحيات المستخدم على الفروع',
    nameEn: 'User branch access',
  },
  {
    resourceCode: 'core.reference',
    moduleKey: 'Core',
    nameAr: 'بيانات مرجعية (دول، لغات)',
    nameEn: 'Reference data (countries, languages)',
  },
  {
    resourceCode: 'core.device-settings',
    moduleKey: 'Core',
    nameAr: 'إعدادات الأجهزة ونقاط البيع',
    nameEn: 'Device and POS settings',
  },
  {
    resourceCode: 'core.print-export',
    moduleKey: 'Core',
    nameAr: 'طباعة وتصدير التقارير',
    nameEn: 'Print and export',
  },
  {
    resourceCode: 'core.print-template',
    moduleKey: 'Core',
    nameAr: 'قوالب الطباعة',
    nameEn: 'Print templates',
  },
  { resourceCode: 'catalog.category', moduleKey: 'Catalog', nameAr: 'التصنيفات', nameEn: 'Categories' },
  { resourceCode: 'catalog.brand', moduleKey: 'Catalog', nameAr: 'العلامات التجارية', nameEn: 'Brands' },
  { resourceCode: 'catalog.unit', moduleKey: 'Catalog', nameAr: 'وحدات القياس', nameEn: 'Units of measure' },
  { resourceCode: 'catalog.product', moduleKey: 'Catalog', nameAr: 'المنتجات', nameEn: 'Products' },
  { resourceCode: 'catalog.variant', moduleKey: 'Catalog', nameAr: 'متغيرات المنتج', nameEn: 'Product variants' },
  { resourceCode: 'catalog.barcode', moduleKey: 'Catalog', nameAr: 'الباركود', nameEn: 'Barcodes' },
  { resourceCode: 'catalog.price-list', moduleKey: 'Catalog', nameAr: 'قوائم الأسعار', nameEn: 'Price lists' },
  {
    resourceCode: 'partners.partner',
    moduleKey: 'Partners',
    nameAr: 'العملاء والموردون',
    nameEn: 'Partners',
  },
  {
    resourceCode: 'partners.workflow',
    moduleKey: 'Partners',
    nameAr: 'مسارات الموافقات',
    nameEn: 'Approval workflows',
  },
  { resourceCode: 'sales.invoice', moduleKey: 'Sales', nameAr: 'فواتير المبيعات', nameEn: 'Sales invoices' },
  { resourceCode: 'sales.return', moduleKey: 'Sales', nameAr: 'مرتجعات المبيعات', nameEn: 'Sales returns' },
  { resourceCode: 'sales.quotation', moduleKey: 'Sales', nameAr: 'عروض الأسعار', nameEn: 'Quotations' },
  { resourceCode: 'crm.lead', moduleKey: 'CRM', nameAr: 'العملاء المحتملون', nameEn: 'Leads' },
  { resourceCode: 'crm.opportunity', moduleKey: 'CRM', nameAr: 'الفرص البيعية', nameEn: 'Opportunities' },
  { resourceCode: 'crm.activity', moduleKey: 'CRM', nameAr: 'أنشطة CRM', nameEn: 'CRM activities' },
  { resourceCode: 'crm.pipeline', moduleKey: 'CRM', nameAr: 'مراحل المسار البيعي', nameEn: 'Pipeline stages' },
  { resourceCode: 'crm.dashboard', moduleKey: 'CRM', nameAr: 'لوحة CRM', nameEn: 'CRM dashboard' },
  { resourceCode: 'crm.report', moduleKey: 'CRM', nameAr: 'تقارير CRM', nameEn: 'CRM reports' },
  {
    resourceCode: 'purchases.invoice',
    moduleKey: 'Purchases',
    nameAr: 'فواتير المشتريات',
    nameEn: 'Purchase invoices',
  },
  {
    resourceCode: 'purchases.return',
    moduleKey: 'Purchases',
    nameAr: 'مرتجعات المشتريات',
    nameEn: 'Purchase returns',
  },
  {
    resourceCode: 'purchases.purchase-request',
    moduleKey: 'Purchases',
    nameAr: 'طلبات الشراء',
    nameEn: 'Purchase requests',
  },
  {
    resourceCode: 'purchases.purchase-order',
    moduleKey: 'Purchases',
    nameAr: 'أوامر الشراء',
    nameEn: 'Purchase orders',
  },
  {
    resourceCode: 'inventory.movement',
    moduleKey: 'Inventory',
    nameAr: 'حركات المخزون',
    nameEn: 'Inventory movements',
  },
  {
    resourceCode: 'inventory.transfer',
    moduleKey: 'Inventory',
    nameAr: 'تحويلات المخزون',
    nameEn: 'Inventory transfers',
  },
  { resourceCode: 'inventory.count', moduleKey: 'Inventory', nameAr: 'الجرد', nameEn: 'Stock counts' },
  {
    resourceCode: 'inventory.reservation',
    moduleKey: 'Inventory',
    nameAr: 'حجوزات المخزون',
    nameEn: 'Inventory reservations',
  },
  {
    resourceCode: 'inventory.batch',
    moduleKey: 'Inventory',
    nameAr: 'دفعات المخزون',
    nameEn: 'Inventory batches',
  },
  {
    resourceCode: 'inventory.balance',
    moduleKey: 'Inventory',
    nameAr: 'أرصدة المخزون',
    nameEn: 'Inventory balances',
  },
  {
    resourceCode: 'inventory.stock-request',
    moduleKey: 'Inventory',
    nameAr: 'طلبات المخزون',
    nameEn: 'Stock requests',
  },
  {
    resourceCode: 'inventory.discrepancy',
    moduleKey: 'Inventory',
    nameAr: 'فروقات التحويل',
    nameEn: 'Transfer discrepancies',
  },
  {
    resourceCode: 'inventory.in-transit',
    moduleKey: 'Inventory',
    nameAr: 'مخزون في الطريق',
    nameEn: 'Inventory in transit',
  },
  {
    resourceCode: 'inventory.serial',
    moduleKey: 'Inventory',
    nameAr: 'الأرقام التسلسلية',
    nameEn: 'Inventory serials',
  },
  {
    resourceCode: 'accounting.account',
    moduleKey: 'Accounting',
    nameAr: 'دليل الحسابات',
    nameEn: 'Chart of accounts',
  },
  {
    resourceCode: 'accounting.journal',
    moduleKey: 'Accounting',
    nameAr: 'قيود اليومية',
    nameEn: 'Journal entries',
  },
  {
    resourceCode: 'accounting.fiscal-year',
    moduleKey: 'Accounting',
    nameAr: 'السنوات المالية',
    nameEn: 'Fiscal years',
  },
  {
    resourceCode: 'accounting.period',
    moduleKey: 'Accounting',
    nameAr: 'الفترات المحاسبية',
    nameEn: 'Accounting periods',
  },
  {
    resourceCode: 'accounting.cost-center',
    moduleKey: 'Accounting',
    nameAr: 'مراكز التكلفة',
    nameEn: 'Cost centers',
  },
  {
    resourceCode: 'accounting.setting',
    moduleKey: 'Accounting',
    nameAr: 'إعدادات المحاسبة',
    nameEn: 'Accounting settings',
  },
  {
    resourceCode: 'accounting.mapping',
    moduleKey: 'Accounting',
    nameAr: 'ربط المستندات بالمحاسبة',
    nameEn: 'Document accounting mapping',
  },
  {
    resourceCode: 'accounting.partner-ledger',
    moduleKey: 'Accounting',
    nameAr: 'أرصدة الشركاء المحاسبية',
    nameEn: 'Partner ledger',
  },
  { resourceCode: 'treasury.safe', moduleKey: 'Treasury', nameAr: 'الخزائن', nameEn: 'Safes' },
  { resourceCode: 'treasury.bank', moduleKey: 'Treasury', nameAr: 'الحسابات البنكية', nameEn: 'Bank accounts' },
  {
    resourceCode: 'treasury.transaction',
    moduleKey: 'Treasury',
    nameAr: 'حركات الخزينة',
    nameEn: 'Treasury transactions',
  },
  { resourceCode: 'treasury.expense', moduleKey: 'Treasury', nameAr: 'المصروفات', nameEn: 'Expenses' },
  {
    resourceCode: 'treasury.expense-category',
    moduleKey: 'Treasury',
    nameAr: 'تصنيفات المصروفات',
    nameEn: 'Expense categories',
  },
  {
    resourceCode: 'treasury.settlement',
    moduleKey: 'Treasury',
    nameAr: 'تسويات الشركاء',
    nameEn: 'Partner settlements',
  },
  {
    resourceCode: 'treasury.payment',
    moduleKey: 'Treasury',
    nameAr: 'مدفوعات الفواتير',
    nameEn: 'Invoice payments',
  },
  {
    resourceCode: 'treasury.cheque',
    moduleKey: 'Treasury',
    nameAr: 'الشيكات',
    nameEn: 'Cheques',
  },
  { resourceCode: 'hr.department', moduleKey: 'HR', nameAr: 'الأقسام', nameEn: 'Departments' },
  { resourceCode: 'hr.job-title', moduleKey: 'HR', nameAr: 'المسميات الوظيفية', nameEn: 'Job titles' },
  { resourceCode: 'hr.employee', moduleKey: 'HR', nameAr: 'الموظفون', nameEn: 'Employees' },
  { resourceCode: 'hr.contract', moduleKey: 'HR', nameAr: 'عقود العمل', nameEn: 'Employment contracts' },
  { resourceCode: 'hr.attendance', moduleKey: 'HR', nameAr: 'الحضور والانصراف', nameEn: 'Attendance' },
  { resourceCode: 'hr.leave-type', moduleKey: 'HR', nameAr: 'أنواع الإجازات', nameEn: 'Leave types' },
  { resourceCode: 'hr.leave-request', moduleKey: 'HR', nameAr: 'طلبات الإجازة', nameEn: 'Leave requests' },
  { resourceCode: 'hr.payroll', moduleKey: 'HR', nameAr: 'الرواتب', nameEn: 'Payroll' },
  { resourceCode: 'hr.settings', moduleKey: 'HR', nameAr: 'إعدادات الموارد البشرية', nameEn: 'HR settings' },
  {
    resourceCode: 'hr.attendance-deduction-rule',
    moduleKey: 'HR',
    nameAr: 'قواعد خصومات التأخير',
    nameEn: 'Attendance deduction rules',
  },
  {
    resourceCode: 'hr.mission-allowance-tier',
    moduleKey: 'HR',
    nameAr: 'فئات بدلات الانتداب',
    nameEn: 'Mission allowance tiers',
  },
  { resourceCode: 'hr.loan-request', moduleKey: 'HR', nameAr: 'طلبات السلف', nameEn: 'Loan requests' },
  { resourceCode: 'hr.mission-request', moduleKey: 'HR', nameAr: 'طلبات المأموريات', nameEn: 'Mission requests' },
  { resourceCode: 'hr.overtime-request', moduleKey: 'HR', nameAr: 'طلبات العمل الإضافي', nameEn: 'Overtime requests' },
  { resourceCode: 'hr.permission-request', moduleKey: 'HR', nameAr: 'طلبات الاستئذان', nameEn: 'Permission requests' },
  {
    resourceCode: 'hr.attendance-adjustment',
    moduleKey: 'HR',
    nameAr: 'تسويات الحضور',
    nameEn: 'Attendance adjustments',
  },
  { resourceCode: 'hr.allowance-request', moduleKey: 'HR', nameAr: 'طلبات البدلات', nameEn: 'Allowance requests' },
  { resourceCode: 'hr.certificate-request', moduleKey: 'HR', nameAr: 'طلبات الشهادات', nameEn: 'Certificate requests' },
  { resourceCode: 'hr.shift-change-request', moduleKey: 'HR', nameAr: 'طلبات تغيير الوردية', nameEn: 'Shift change requests' },
  { resourceCode: 'hr.performance', moduleKey: 'HR', nameAr: 'تقييم الأداء', nameEn: 'Performance management' },
  { resourceCode: 'hr.training', moduleKey: 'HR', nameAr: 'التدريب والتطوير', nameEn: 'Training and development' },
  { resourceCode: 'hr.disciplinary', moduleKey: 'HR', nameAr: 'الخدمات القانونية', nameEn: 'Legal services' },
  { resourceCode: 'hr.public-holiday', moduleKey: 'HR', nameAr: 'الإجازات الرسمية', nameEn: 'Public holidays' },
  { resourceCode: 'hr.org-chart', moduleKey: 'HR', nameAr: 'الهيكل التنظيمي', nameEn: 'Organization chart' },
  { resourceCode: 'platform.audit', moduleKey: 'Platform', nameAr: 'سجل التدقيق', nameEn: 'Audit log' },
  { resourceCode: 'platform.attachment', moduleKey: 'Platform', nameAr: 'المرفقات', nameEn: 'Attachments' },
  {
    resourceCode: 'platform.notification',
    moduleKey: 'Platform',
    nameAr: 'الإشعارات',
    nameEn: 'Notifications',
  },
  {
    resourceCode: 'platform.chat',
    moduleKey: 'Platform',
    nameAr: 'الدردشة',
    nameEn: 'Chat',
  },
  {
    resourceCode: 'platform.ai-assistant',
    moduleKey: 'Platform',
    nameAr: 'المساعد الذكي',
    nameEn: 'AI Assistant',
  },
  { resourceCode: 'platform.approval', moduleKey: 'Platform', nameAr: 'سجل الموافقات', nameEn: 'Approval log' },
  { resourceCode: 'pos.shift', moduleKey: 'POS', nameAr: 'ورديات نقطة البيع', nameEn: 'POS shifts' },
  {
    resourceCode: 'pos.transaction',
    moduleKey: 'POS',
    nameAr: 'معاملات نقطة البيع',
    nameEn: 'POS transactions',
  },
  { resourceCode: 'reports.view', moduleKey: 'Reports', nameAr: 'عرض التقارير', nameEn: 'View reports' },
  {
    resourceCode: 'maintenance.work-order',
    moduleKey: 'Maintenance',
    nameAr: 'أوامر الصيانة',
    nameEn: 'Maintenance work orders',
  },
  {
    resourceCode: 'manufacturing.work-center',
    moduleKey: 'Manufacturing',
    nameAr: 'مراكز العمل',
    nameEn: 'Work centers',
  },
  {
    resourceCode: 'manufacturing.bom',
    moduleKey: 'Manufacturing',
    nameAr: 'قوائم المواد',
    nameEn: 'Bills of material',
  },
  {
    resourceCode: 'manufacturing.production-order',
    moduleKey: 'Manufacturing',
    nameAr: 'أوامر الإنتاج',
    nameEn: 'Production orders',
  },
  {
    resourceCode: 'manufacturing.settings',
    moduleKey: 'Manufacturing',
    nameAr: 'إعدادات التصنيع',
    nameEn: 'Manufacturing settings',
  },
  {
    resourceCode: 'manufacturing.reordering-rule',
    moduleKey: 'Manufacturing',
    nameAr: 'قواعد إعادة الطلب',
    nameEn: 'Reordering rules',
  },
  {
    resourceCode: 'manufacturing.report',
    moduleKey: 'Manufacturing',
    nameAr: 'تقارير التصنيع',
    nameEn: 'Manufacturing reports',
  },
  {
    resourceCode: 'mro.teardown-order',
    moduleKey: 'MRO',
    nameAr: 'طلبات الفك',
    nameEn: 'Teardown orders',
  },
  {
    resourceCode: 'mro.teardown-reason-code',
    moduleKey: 'MRO',
    nameAr: 'أكواد أسباب الفك',
    nameEn: 'Teardown reason codes',
  },
];

/** Preferred module card order in the permissions UI. */
export const PERMISSION_MODULE_ORDER: readonly string[] = [
  'Core',
  'Catalog',
  'Partners',
  'Sales',
  'CRM',
  'Purchases',
  'Inventory',
  'Accounting',
  'Treasury',
  'HR',
  'Platform',
  'POS',
  'Reports',
  'Manufacturing',
  'Maintenance',
  'MRO',
];

function segmentToPascal(segment: string): string {
  return segment
    .split('-')
    .map((p) => (p.length ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : ''))
    .join('');
}

/**
 * Builds API permission code, e.g. `core.dashboard` + `View` → `Core.Dashboard.View`.
 * When the last resource segment matches the action (e.g. `reports.view` + `View`), the segment
 * is not duplicated — result is `Reports.View`, not `Reports.View.View`.
 */
export function buildEaglePermissionCode(resourceCode: string, action: PermissionAction): string {
  const parts = resourceCode.split('.').filter(Boolean);
  if (parts.length >= 2) {
    const lastSeg = parts[parts.length - 1]!;
    if (segmentToPascal(lastSeg) === action) {
      return parts.slice(0, -1).map(segmentToPascal).join('.') + '.' + action;
    }
  }
  return parts.map(segmentToPascal).join('.') + '.' + action;
}

const PERMISSION_ACTIONS_LOWER = new Set(PERMISSION_ACTIONS.map((a) => a.toLowerCase()));

/**
 * Canonical key for permission comparison.
 * Accepts API codes (`accounting.fiscal-year.view`) and UI codes (`Accounting.FiscalYear.View`).
 */
export function normalizePermissionKey(code: string): string {
  const parts = code.trim().toLowerCase().split('.').filter(Boolean);
  if (!parts.length) {
    return '';
  }
  const last = parts[parts.length - 1]!;
  let action: string | null = null;
  let resourceParts = parts;
  if (PERMISSION_ACTIONS_LOWER.has(last)) {
    action = last;
    resourceParts = parts.slice(0, -1);
  }
  const resource = resourceParts.map((seg) => seg.replace(/-/g, '')).join('.');
  return action ? `${resource}.${action}` : resource;
}

export function permissionsMatch(expected: string, granted: string): boolean {
  return normalizePermissionKey(expected) === normalizePermissionKey(granted);
}

/** `Core.Foo.View.View` → `Core.Foo.View` (compat matrix strings that duplicated the action). */
export function collapseDuplicatePermissionActionSuffix(code: string): string | null {
  const t = code.trim();
  const m = t.match(/^(.+)\.(View|Edit|Create|Delete|Approve|Print|Export)\.\2$/i);
  return m ? `${m[1]}.${m[2]}` : null;
}

/** Resolves `publicId` from lookup for a built or server permission code string. */
export function resolveLookupPublicIdForApiCode(
  lookup: readonly { publicId: string; code: string }[],
  apiCode: string,
): string | null {
  const want = normalizePermissionKey(apiCode);
  if (!want) {
    return null;
  }
  for (const row of lookup) {
    if (normalizePermissionKey(row.code) === want) {
      return row.publicId;
    }
  }
  const collapsed = collapseDuplicatePermissionActionSuffix(apiCode);
  if (collapsed) {
    const w2 = normalizePermissionKey(collapsed);
    for (const row of lookup) {
      if (normalizePermissionKey(row.code) === w2) {
        return row.publicId;
      }
    }
  }
  return null;
}

export function resourceDisplayName(def: ResourcePermissionDefinition, lang: LocaleId): string {
  return lang === 'en' ? def.nameEn : def.nameAr;
}

export function actionLabel(action: PermissionAction, lang: LocaleId): string {
  const idx = PERMISSION_ACTIONS.indexOf(action);
  const row = PERMISSION_ACTION_LABELS[idx];
  return row ? (lang === 'en' ? row.en : row.ar) : action;
}

export function groupCatalogByModule(
  catalog: readonly ResourcePermissionDefinition[] = PERMISSION_RESOURCE_CATALOG,
): Map<string, ResourcePermissionDefinition[]> {
  const m = new Map<string, ResourcePermissionDefinition[]>();
  for (const d of catalog) {
    const arr = m.get(d.moduleKey) ?? [];
    arr.push(d);
    m.set(d.moduleKey, arr);
  }
  return m;
}

export function orderedModuleKeys(grouped: Map<string, ResourcePermissionDefinition[]>): string[] {
  const keys = [...grouped.keys()];
  const order = PERMISSION_MODULE_ORDER;
  return keys.sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    const sa = ia === -1 ? order.length : ia;
    const sb = ib === -1 ? order.length : ib;
    if (sa !== sb) {
      return sa - sb;
    }
    return a.localeCompare(b);
  });
}

/** Map API permission code → publicId from lookup list. */
export function permissionLookupByCode(
  items: readonly { publicId: string; code: string }[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const it of items) {
    map.set(it.code.trim(), it.publicId);
  }
  return map;
}

/** Permission codes represented by the standard resource × action matrix. */
export function listMatrixCatalogPermissionCodes(): ReadonlySet<string> {
  const codes = new Set<string>();
  for (const def of PERMISSION_RESOURCE_CATALOG) {
    for (const action of PERMISSION_ACTIONS) {
      codes.add(buildEaglePermissionCode(def.resourceCode, action).toLowerCase());
    }
  }
  return codes;
}
