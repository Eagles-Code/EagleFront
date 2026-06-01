import { BANK_ACCOUNT_PERMISSIONS } from '../../core/treasury/bank-accounts-permissions';
import { EXPENSE_CATEGORY_PERMISSIONS } from '../../core/treasury/expense-categories-permissions';

export interface ShellNavItem {
  path: string;
  labelKey: string;
  /** When true, only `/app` matches, not `/app/profile`. */
  exact?: boolean;
  /** When set, the link is shown only if the user has this permission. */
  viewPermission?: string;
}

export interface ShellNavSection {
  id: string;
  labelKey: string;
  items: ShellNavItem[];
}

export const SHELL_NAV_SECTIONS: ShellNavSection[] = [
  {
    id: 'core',
    labelKey: 'shell.nav.sections.core',
    items: [
      { path: '/app', labelKey: 'shell.nav.items.dashboard', exact: true },
      { path: '/app/organization', labelKey: 'shell.nav.items.organizationProfile' },
      { path: '/app/branches', labelKey: 'shell.nav.items.branchManagement' },
      {
        path: '/app/tax-rates',
        labelKey: 'shell.nav.items.taxRateManagement',
        viewPermission: 'Core.Tax.View',
      },
    ],
  },
  {
    id: 'partners',
    labelKey: 'shell.nav.sections.partners',
    items: [{ path: '/app/partners', labelKey: 'shell.nav.items.partners' }],
  },
  {
    id: 'settings',
    labelKey: 'shell.nav.sections.settings',
    items: [{ path: '/app/sequences', labelKey: 'shell.nav.items.sequences' }],
  },
  {
    id: 'inventory',
    labelKey: 'shell.nav.sections.inventory',
    items: [
      { path: '/app/products/products', labelKey: 'shell.nav.items.productCatalog' },
      { path: '/app/inventory-warehouses', labelKey: 'shell.nav.items.inventoryWarehouses' },
    ],
  },
  {
    id: 'products',
    labelKey: 'shell.nav.sections.products',
    items: [
      { path: '/app/products/products', labelKey: 'shell.nav.items.productCatalog' },
      {
        path: '/app/products/units',
        labelKey: 'shell.nav.items.units',
        viewPermission: 'Catalog.Unit.View',
      },
      {
        path: '/app/products/brands',
        labelKey: 'shell.nav.items.brands',
        viewPermission: 'Catalog.Brand.View',
      },
      {
        path: '/app/products/categories',
        labelKey: 'shell.nav.items.categories',
        viewPermission: 'Catalog.Category.View',
      },
      {
        path: '/app/products/price-lists',
        labelKey: 'shell.nav.items.priceLists',
        viewPermission: 'Catalog.PriceList.View',
      },
    ],
  },
  {
    id: 'accounting',
    labelKey: 'shell.nav.sections.accounting',
    items: [
      {
        path: '/app/fiscal-years',
        labelKey: 'shell.nav.items.fiscalYears',
        viewPermission: 'Accounting.FiscalYear.View',
      },
      {
        path: '/app/cost-centers',
        labelKey: 'shell.nav.items.costCenters',
        viewPermission: 'Accounting.CostCenter.View',
      },
      {
        path: '/app/chart-of-accounts',
        labelKey: 'shell.nav.items.chartOfAccounts',
        viewPermission: 'Accounting.Account.View',
      },
      {
        path: '/app/journal-entries',
        labelKey: 'shell.nav.items.journalEntries',
        viewPermission: 'accounting.journal.view',
      },
      {
        path: '/app/accounting-reports',
        labelKey: 'shell.nav.items.accountingReports',
        viewPermission: 'accounting.journal.view',
      },
      {
        path: '/app/accounting-settings',
        labelKey: 'shell.nav.items.accountingSettings',
        viewPermission: 'accounting.setting.view',
      },
    ],
  },
  {
    id: 'treasury',
    labelKey: 'shell.nav.sections.treasury',
    items: [
      {
        path: '/app/treasury/safes',
        labelKey: 'shell.nav.items.safes',
        viewPermission: 'Treasury.Safe.View',
      },
      {
        path: '/app/treasury/bank-accounts',
        labelKey: 'shell.nav.items.bankAccounts',
        viewPermission: BANK_ACCOUNT_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/expense-categories',
        labelKey: 'shell.nav.items.expenseCategories',
        viewPermission: EXPENSE_CATEGORY_PERMISSIONS.view,
      },
    ],
  },
  {
    id: 'finance',
    labelKey: 'shell.nav.sections.finance',
    items: [
      { path: '/app/finance-invoices', labelKey: 'shell.nav.items.financeInvoices' },
      { path: '/app/finance-reports', labelKey: 'shell.nav.items.financeReports' },
    ],
  },
  {
    id: 'identity',
    labelKey: 'shell.nav.sections.identity',
    items: [
      { path: '/app/user-management', labelKey: 'shell.nav.items.userManagement' },
      { path: '/app/role-management', labelKey: 'shell.nav.items.roleManagement' },
    ],
  },
];

export function normalizeUrlPath(url: string): string {
  const path = url.split('?')[0] ?? '';
  if (path.length > 1 && path.endsWith('/')) {
    return path.slice(0, -1);
  }
  return path;
}

export function urlMatchesNavItem(url: string, item: ShellNavItem): boolean {
  const u = normalizeUrlPath(url);
  const p = normalizeUrlPath(item.path);
  if (item.exact) {
    return u === p;
  }
  return u === p || u.startsWith(`${p}/`);
}

export function findSectionIdForUrl(url: string): string | null {
  for (const section of SHELL_NAV_SECTIONS) {
    for (const item of section.items) {
      if (urlMatchesNavItem(url, item)) {
        return section.id;
      }
    }
  }
  return null;
}
