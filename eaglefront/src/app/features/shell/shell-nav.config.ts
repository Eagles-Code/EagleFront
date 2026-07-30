import { PURCHASE_REQUEST_PERMISSIONS } from '../../core/purchases/purchase-request-permissions';
import { PURCHASE_ORDER_PERMISSIONS } from '../../core/purchases/purchase-order-permissions';
import { PURCHASE_INVOICE_PERMISSIONS } from '../../core/purchases/purchase-invoice-permissions';
import { PURCHASE_RETURN_PERMISSIONS } from '../../core/purchases/purchase-return-permissions';
import { SALES_QUOTATION_PERMISSIONS } from '../../core/sales/sales-quotation-permissions';
import { SALES_INVOICE_PERMISSIONS } from '../../core/sales/sales-invoice-permissions';
import { SALES_RETURN_PERMISSIONS } from '../../core/sales/sales-return-permissions';
import { INVENTORY_BALANCE_PERMISSIONS } from '../../core/inventory/inventory-balance-permissions';
import { INVENTORY_BATCH_PERMISSIONS } from '../../core/inventory/inventory-batch-permissions';
import { INVENTORY_MOVEMENT_PERMISSIONS } from '../../core/inventory/inventory-movement-permissions';
import { INVENTORY_COUNT_NAV_PERMISSION_ALIASES } from '../../core/inventory/inventory-count-session-permissions';
import { INVENTORY_TRANSFER_PERMISSIONS } from '../../core/inventory/inventory-transfer-permissions';
import { STOCK_REQUEST_PERMISSIONS } from '../../core/inventory/stock-request-permissions';
import { INVENTORY_DISCREPANCY_PERMISSIONS } from '../../core/inventory/inventory-discrepancy-permissions';
import { INVENTORY_SERIAL_VIEW_PERMISSION_ALIASES } from '../../core/inventory/inventory-serial-permissions';
import { BANK_ACCOUNT_PERMISSIONS } from '../../core/treasury/bank-accounts-permissions';
import {
  ATTENDANCE_NAV_PERMISSION_ALIASES,
  EMPLOYEE_NAV_PERMISSION_ALIASES,
  LEAVE_REQUEST_NAV_PERMISSION_ALIASES_FOR_HR,
  DEPARTMENT_NAV_PERMISSION_ALIASES,
  JOB_TITLE_NAV_PERMISSION_ALIASES,
  LEAVE_TYPE_NAV_PERMISSION_ALIASES,
  PAYROLL_NAV_PERMISSION_ALIASES,
  HR_REQUEST_NAV_PERMISSION_ALIASES,
  HR_APPROVAL_NAV_PERMISSION_ALIASES,
  HR_SETTINGS_NAV_PERMISSION_ALIASES,
  HR_PUBLIC_HOLIDAY_NAV_PERMISSION_ALIASES,
} from '../../core/hr/hr-nav-permissions';
import { LEGAL_RECORDS_NAV_PERMISSION_ALIASES } from '../../core/hr/legal-records-permissions';
import { HR_REPORT_NAV_PERMISSION_ALIASES } from '../../core/reports/hr-report-permissions';
import { REPORTS_NAV_PERMISSION_ALIASES } from '../../core/reports/reports-permissions';
import { EXPENSE_CATEGORY_PERMISSIONS } from '../../core/treasury/expense-categories-permissions';
import { DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS } from '../../core/accounting/document-accounting-mappings-permissions';
import { EXPENSE_PERMISSIONS } from '../../core/treasury/expenses-permissions';
import { TRANSACTION_PERMISSIONS } from '../../core/treasury/transactions-permissions';
import { INVOICE_PAYMENT_PERMISSIONS } from '../../core/treasury/invoice-payments-permissions';
import { CHEQUE_PERMISSIONS } from '../../core/treasury/cheques-permissions';
import { ELECTRONIC_WALLET_PERMISSIONS } from '../../core/treasury/electronic-wallets-permissions';
import { MAINTENANCE_WORK_ORDER_PERMISSIONS } from '../../core/maintenance/maintenance-work-order-permissions';
import {
  TEARDOWN_ORDER_CREATE_NAV_PERMISSION_ALIASES,
  TEARDOWN_ORDER_NAV_PERMISSION_ALIASES,
} from '../../core/mro/teardown-order-permissions';
import { TEARDOWN_REASON_CODE_NAV_PERMISSION_ALIASES } from '../../core/mro/teardown-reason-code-permissions';
import { BOM_NAV_PERMISSION_ALIASES } from '../../core/manufacturing/bom-permissions';
import { MANUFACTURING_SETTINGS_PERMISSIONS } from '../../core/manufacturing/manufacturing-settings-permissions';
import { WORK_CENTER_PERMISSIONS } from '../../core/manufacturing/work-center-permissions';
import { PRODUCTION_ORDER_PERMISSIONS } from '../../core/manufacturing/production-order-permissions';
import { MANUFACTURING_REPORT_PERMISSIONS } from '../../core/manufacturing/manufacturing-report-permissions';
import { FIXED_ASSETS_ASSET_PERMISSIONS } from '../../core/fixed-assets/fixed-assets-permissions';
import {
  CRM_ACTIVITY_PERMISSIONS,
  CRM_DASHBOARD_PERMISSIONS,
  CRM_LEAD_PERMISSIONS,
  CRM_OPPORTUNITY_PERMISSIONS,
  CRM_REPORT_PERMISSIONS,
} from '../../core/crm/crm-lead-permissions';
import {
  PROJECT_BUDGET_LINE_PERMISSIONS,
  PROJECT_PERMISSIONS,
  PROJECT_RESOURCE_ALLOCATION_PERMISSIONS,
  PROJECT_TASK_PERMISSIONS,
  PROJECT_TIMESHEET_PERMISSIONS,
  PROJECT_WORK_ITEM_PERMISSIONS,
} from '../../core/projects/project-permissions';

import { DATA_IMPORT_ENTITIES } from '../../core/master-data-imports/data-import-entity.config';

const CORE_DASHBOARD_VIEW = 'Core.Dashboard.View';

const moduleDashboardNav = (path: string, labelKey = 'shell.nav.items.dashboard'): ShellNavItem => ({
  path,
  labelKey,
  icon: 'dashboard',
  viewPermission: CORE_DASHBOARD_VIEW,
});

export interface ShellNavItem {
  path: string;
  labelKey: string;
  /** Material Symbols icon name when shown beside the label. */
  icon?: string;
  /** When true, only `/app` matches, not `/app/profile`. */
  exact?: boolean;
  /** When set, the link is shown only if the user has this permission. */
  viewPermission?: string;
  /** When set, the link is shown if the user has any of these permissions (profile or JWT). */
  viewPermissions?: readonly string[];
  /** When set, the link is active if the URL matches any of these patterns. */
  activeUrlPatterns?: readonly RegExp[];
  /** When set, the link is not active if the URL matches any of these patterns. */
  excludeActiveUrlPatterns?: readonly RegExp[];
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
    id: 'data-import',
    labelKey: 'shell.nav.sections.dataImport',
    items: DATA_IMPORT_ENTITIES.map((entity) => ({
      path: `/app/data-import/${entity.route}`,
      labelKey: entity.titleKey,
      icon: 'upload_file' as const,
      viewPermission: entity.createPermission,
    })),
  },
  {
    id: 'partners',
    labelKey: 'shell.nav.sections.partners',
    items: [{ path: '/app/partners', labelKey: 'shell.nav.items.partners' }, moduleDashboardNav('/app/partners/dashboard')],
  },
  {
    id: 'settings',
    labelKey: 'shell.nav.sections.settings',
    items: [
      { path: '/app/sequences', labelKey: 'shell.nav.items.sequences' },
      {
        path: '/app/print-templates',
        labelKey: 'shell.nav.items.printTemplates',
        viewPermission: 'Core.PrintTemplate.View',
      },
      {
        path: '/app/audit-log',
        labelKey: 'shell.nav.items.auditLog',
        viewPermission: 'reports.view.view',
      },
      moduleDashboardNav('/app/audit-log/dashboard'),
    ],
  },
  {
    id: 'inventory',
    labelKey: 'shell.nav.sections.inventory',
    items: [
      moduleDashboardNav('/app/inventory/dashboard'),
      { path: '/app/inventory/balances', labelKey: 'shell.nav.items.inventoryBalances' },
      {
        path: '/app/inventory/mrp-shortages',
        labelKey: 'shell.nav.items.inventoryMrpShortages',
        viewPermission: MANUFACTURING_REPORT_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/movements',
        labelKey: 'shell.nav.items.inventoryMovements',
        viewPermission: INVENTORY_MOVEMENT_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/item-ledger',
        labelKey: 'shell.nav.items.inventoryItemLedger',
        viewPermission: INVENTORY_MOVEMENT_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/batches',
        labelKey: 'shell.nav.items.inventoryBatches',
        viewPermission: INVENTORY_BATCH_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/opening-balances',
        labelKey: 'shell.nav.items.inventoryOpeningBalances',
        viewPermission: INVENTORY_BALANCE_PERMISSIONS.create,
      },
      {
        path: '/app/inventory/write-offs',
        labelKey: 'shell.nav.items.inventoryWriteOffs',
      },
      {
        path: '/app/inventory/transfers',
        labelKey: 'shell.nav.items.inventoryTransfers',
        viewPermission: INVENTORY_TRANSFER_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/stock-requests',
        labelKey: 'shell.nav.items.stockRequests',
        viewPermission: STOCK_REQUEST_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/discrepancies',
        labelKey: 'shell.nav.items.discrepancies',
        viewPermission: INVENTORY_DISCREPANCY_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/count-sessions',
        labelKey: 'shell.nav.items.inventoryCountSessions',
        viewPermissions: INVENTORY_COUNT_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/inventory/serial-numbers',
        labelKey: 'shell.nav.items.inventorySerialNumbers',
        viewPermissions: INVENTORY_SERIAL_VIEW_PERMISSION_ALIASES,
      },
      { path: '/app/products/products', labelKey: 'shell.nav.items.productCatalog' },
      { path: '/app/inventory-warehouses', labelKey: 'shell.nav.items.inventoryWarehouses' },
    ],
  },
  {
    id: 'purchases',
    labelKey: 'shell.nav.sections.purchases',
    items: [
      moduleDashboardNav('/app/purchases/dashboard'),
      {
        path: '/app/purchases/requests',
        labelKey: 'shell.nav.items.purchaseRequests',
        viewPermission: PURCHASE_REQUEST_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/orders',
        labelKey: 'shell.nav.items.purchaseOrders',
        viewPermission: PURCHASE_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/goods-receipts',
        labelKey: 'shell.nav.items.goodsReceipts',
        viewPermission: PURCHASE_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/rfqs',
        labelKey: 'shell.nav.items.rfqs',
        viewPermission: PURCHASE_REQUEST_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/invoices',
        labelKey: 'shell.nav.items.purchaseInvoices',
        viewPermission: PURCHASE_INVOICE_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/returns',
        labelKey: 'shell.nav.items.purchaseReturns',
        viewPermission: PURCHASE_RETURN_PERMISSIONS.view,
      },
    ],
  },
  {
    id: 'sales',
    labelKey: 'shell.nav.sections.sales',
    items: [
      moduleDashboardNav('/app/sales/dashboard'),
      {
        path: '/app/sales/invoices',
        labelKey: 'shell.nav.items.salesInvoices',
        viewPermission: SALES_INVOICE_PERMISSIONS.view,
      },
      {
        path: '/app/sales/returns',
        labelKey: 'shell.nav.items.salesReturns',
        viewPermission: SALES_RETURN_PERMISSIONS.view,
      },
      {
        path: '/app/sales/pos',
        labelKey: 'shell.nav.items.salesPos',
        viewPermission: SALES_INVOICE_PERMISSIONS.create,
      },
      {
        path: '/app/sales/shifts',
        labelKey: 'shell.nav.items.posShifts',
        viewPermission: SALES_INVOICE_PERMISSIONS.create,
      },
      {
        path: '/app/sales/quotations',
        labelKey: 'shell.nav.items.salesQuotations',
        viewPermission: SALES_QUOTATION_PERMISSIONS.view,
      },
      {
        path: '/app/sales/representatives',
        labelKey: 'shell.nav.items.salesRepresentatives',
        viewPermission: SALES_INVOICE_PERMISSIONS.view,
      },
      {
        path: '/app/sales/settings',
        labelKey: 'shell.nav.items.salesSettings',
        viewPermissions: [
          SALES_INVOICE_PERMISSIONS.view,
          'Core.DeviceSettings.View',
          'core.device-settings.view',
        ],
      },
    ],
  },
  {
    id: 'projects',
    labelKey: 'shell.nav.sections.projects',
    items: [
      moduleDashboardNav('/app/projects/dashboard'),
      {
        path: '/app/projects',
        labelKey: 'shell.nav.items.projects',
        icon: 'folder_special',
        viewPermission: PROJECT_PERMISSIONS.view,
        excludeActiveUrlPatterns: [/^\/app\/projects\/wbs-gantt(\/|$)/, /^\/app\/projects\/my-tasks(\/|$)/, /^\/app\/projects\/my-timesheet(\/|$)/, /^\/app\/projects\/timesheet-approval(\/|$)/, /^\/app\/projects\/resource-capacity-planning(\/|$)/, /^\/app\/projects\/budget-setup(\/|$)/],
      },
      {
        path: '/app/projects/budget-setup',
        labelKey: 'shell.nav.items.projectsBudgetSetup',
        icon: 'account_balance_wallet',
        viewPermission: PROJECT_BUDGET_LINE_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/budget-setup(\/|$)/],
      },
      {
        path: '/app/projects/my-tasks',
        labelKey: 'shell.nav.items.projectsMyTasks',
        icon: 'view_kanban',
        viewPermission: PROJECT_TASK_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/my-tasks(\/|$)/],
      },
      {
        path: '/app/projects/my-timesheet',
        labelKey: 'shell.nav.items.projectsMyTimesheet',
        icon: 'schedule',
        viewPermission: PROJECT_TIMESHEET_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/my-timesheet(\/|$)/],
      },
      {
        path: '/app/projects/timesheet-approval',
        labelKey: 'shell.nav.items.projectsTimesheetApproval',
        icon: 'fact_check',
        viewPermission: PROJECT_TIMESHEET_PERMISSIONS.approve,
        activeUrlPatterns: [/^\/app\/projects\/timesheet-approval(\/|$)/],
      },
      {
        path: '/app/projects/wbs-gantt',
        labelKey: 'shell.nav.items.projectsWbsGantt',
        icon: 'view_timeline',
        viewPermission: PROJECT_WORK_ITEM_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/wbs-gantt(\/|$)/],
      },
      {
        path: '/app/projects/resource-capacity-planning',
        labelKey: 'shell.nav.items.projectsResourceCapacityPlanning',
        icon: 'groups',
        viewPermission: PROJECT_RESOURCE_ALLOCATION_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/resource-capacity-planning(\/|$)/],
      },
    ],
  },
  {
    id: 'crm',
    labelKey: 'shell.nav.sections.crm',
    items: [
      {
        path: '/app/crm/dashboard',
        labelKey: 'crm.shell.navDashboard',
        icon: 'dashboard',
        viewPermission: CRM_DASHBOARD_PERMISSIONS.view,
      },
      {
        path: '/app/crm/leads',
        labelKey: 'crm.shell.navLeads',
        icon: 'person_add',
        viewPermission: CRM_LEAD_PERMISSIONS.view,
      },
      {
        path: '/app/crm/pipeline',
        labelKey: 'crm.shell.navPipeline',
        icon: 'view_kanban',
        viewPermission: CRM_OPPORTUNITY_PERMISSIONS.view,
      },
      {
        path: '/app/crm/activities/calendar',
        labelKey: 'crm.shell.navActivities',
        icon: 'calendar_month',
        viewPermission: CRM_ACTIVITY_PERMISSIONS.view,
      },
      {
        path: '/app/crm/reports',
        labelKey: 'crm.shell.navReports',
        icon: 'analytics',
        viewPermission: CRM_REPORT_PERMISSIONS.view,
      },
    ],
  },
  {
    id: 'manufacturing',
    labelKey: 'shell.nav.sections.manufacturing',
    items: [
      {
        path: '/app/manufacturing/boms',
        labelKey: 'shell.nav.items.manufacturingBoms',
        icon: 'account_tree',
        excludeActiveUrlPatterns: [/^\/app\/manufacturing\/boms\/[^/]+\/routing$/],
      },
      {
        path: '/app/manufacturing/bom-cost-simulator',
        labelKey: 'shell.nav.items.manufacturingBomCostSimulator',
        icon: 'calculate',
        viewPermission: MANUFACTURING_REPORT_PERMISSIONS.view,
      },
      {
        path: '/app/manufacturing/routing',
        labelKey: 'shell.nav.items.manufacturingRouting',
        icon: 'route',
        viewPermissions: BOM_NAV_PERMISSION_ALIASES,
        activeUrlPatterns: [/^\/app\/manufacturing\/boms\/[^/]+\/routing$/],
      },
      {
        path: '/app/manufacturing/work-centers',
        labelKey: 'shell.nav.items.manufacturingWorkCenters',
        icon: 'factory',
        viewPermission: WORK_CENTER_PERMISSIONS.view,
      },
      {
        path: '/app/manufacturing/production-dashboard',
        labelKey: 'shell.nav.items.manufacturingProductionDashboard',
        icon: 'dashboard',
        viewPermission: MANUFACTURING_REPORT_PERMISSIONS.view,
      },
      {
        path: '/app/manufacturing/variance-report',
        labelKey: 'shell.nav.items.manufacturingVarianceReport',
        icon: 'payments',
        viewPermission: MANUFACTURING_REPORT_PERMISSIONS.view,
      },
      {
        path: '/app/manufacturing/oee-report',
        labelKey: 'shell.nav.items.manufacturingOeeReport',
        icon: 'speed',
        viewPermission: MANUFACTURING_REPORT_PERMISSIONS.view,
      },
      {
        path: '/app/manufacturing/traceability-report',
        labelKey: 'shell.nav.items.manufacturingTraceabilityReport',
        icon: 'history_edu',
        viewPermission: MANUFACTURING_REPORT_PERMISSIONS.view,
      },
      {
        path: '/app/manufacturing/production-orders',
        labelKey: 'shell.nav.items.manufacturingProductionOrders',
        icon: 'precision_manufacturing',
        viewPermission: PRODUCTION_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/manufacturing/production-operations',
        labelKey: 'shell.nav.items.manufacturingProductionOperations',
        icon: 'engineering',
        viewPermission: PRODUCTION_ORDER_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/manufacturing\/production-orders\/[^/]+$/],
      },
      {
        path: '/app/manufacturing/material-issue',
        labelKey: 'shell.nav.items.manufacturingMaterialIssue',
        icon: 'output',
        viewPermission: PRODUCTION_ORDER_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/manufacturing\/production-orders\/[^/]+\/material-issue$/],
      },
      {
        path: '/app/manufacturing/production-receipt',
        labelKey: 'shell.nav.items.manufacturingProductionReceipt',
        icon: 'inventory_2',
        viewPermission: PRODUCTION_ORDER_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/manufacturing\/production-orders\/[^/]+\/production-receipt$/],
      },
      {
        path: '/app/manufacturing/reordering-rules',
        labelKey: 'shell.nav.items.manufacturingReorderingRules',
        icon: 'autorenew',
      },
      {
        path: '/app/manufacturing/settings',
        labelKey: 'shell.nav.items.manufacturingSettings',
        icon: 'settings',
        viewPermission: MANUFACTURING_SETTINGS_PERMISSIONS.view,
      },
    ],
  },
  {
    id: 'maintenance',
    labelKey: 'shell.nav.sections.maintenance',
    items: [
      {
        path: '/app/maintenance',
        labelKey: 'shell.nav.items.maintenanceDashboard',
        exact: true,
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/maintenance/work-orders',
        labelKey: 'shell.nav.items.maintenanceWorkOrders',
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/maintenance/integration-sales',
        labelKey: 'shell.nav.items.maintenanceIntegrationSales',
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/maintenance/years',
        labelKey: 'shell.nav.items.maintenanceYears',
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
    ],
  },
  {
    id: 'mro',
    labelKey: 'shell.nav.sections.mro',
    items: [
      {
        path: '/app/mro',
        labelKey: 'shell.nav.items.mroDashboard',
        exact: true,
        icon: 'dashboard',
        viewPermissions: TEARDOWN_ORDER_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/mro/teardown-orders',
        labelKey: 'shell.nav.items.mroTeardownOrders',
        icon: 'build_circle',
        excludeActiveUrlPatterns: [/^\/app\/mro\/teardown-orders\/new$/],
        viewPermissions: TEARDOWN_ORDER_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/mro/teardown-orders/new',
        labelKey: 'shell.nav.items.mroNewTeardownOrder',
        icon: 'add_circle',
        viewPermissions: TEARDOWN_ORDER_CREATE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/mro/disassembled-parts',
        labelKey: 'shell.nav.items.mroDisassembledParts',
        icon: 'inventory_2',
        viewPermissions: TEARDOWN_ORDER_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/mro/genealogy',
        labelKey: 'shell.nav.items.mroSerialGenealogy',
        icon: 'account_tree',
        viewPermissions: TEARDOWN_ORDER_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/mro/settings/reason-codes',
        labelKey: 'shell.nav.items.mroReasonCodes',
        icon: 'settings',
        viewPermissions: TEARDOWN_REASON_CODE_NAV_PERMISSION_ALIASES,
      },
    ],
  },
  {
    id: 'products',
    labelKey: 'shell.nav.sections.products',
    items: [
      moduleDashboardNav('/app/products/dashboard'),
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
      moduleDashboardNav('/app/chart-of-accounts/dashboard'),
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
        path: '/app/fixed-assets',
        labelKey: 'shell.nav.items.fixedAssetsDashboard',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
      },
      {
        path: '/app/fixed-assets/categories',
        labelKey: 'shell.nav.items.fixedAssetsCategories',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
      },
      {
        path: '/app/fixed-assets/register',
        labelKey: 'shell.nav.items.fixedAssetsRegister',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
      },
      {
        path: '/app/fixed-assets/depreciation',
        labelKey: 'shell.nav.items.fixedAssetsDepreciation',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
      },
      {
        path: '/app/fixed-assets/reports/asset-register',
        labelKey: 'shell.nav.items.fixedAssetsReport',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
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
      {
        path: '/app/document-accounting-mappings',
        labelKey: 'shell.nav.items.documentAccountingMappings',
        viewPermission: DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS.view,
      },
    ],
  },
  {
    id: 'treasury',
    labelKey: 'shell.nav.sections.treasury',
    items: [
      moduleDashboardNav('/app/treasury/dashboard'),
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
      {
        path: '/app/treasury/expenses',
        labelKey: 'shell.nav.items.expenses',
        viewPermission: EXPENSE_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/transactions',
        labelKey: 'shell.nav.items.transactions',
        viewPermission: TRANSACTION_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/invoice-payments',
        labelKey: 'shell.nav.items.invoicePayments',
        viewPermission: INVOICE_PAYMENT_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/cheques/receivable',
        labelKey: 'shell.nav.items.chequesReceivable',
        viewPermission: CHEQUE_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/cheques/payable',
        labelKey: 'shell.nav.items.chequesPayable',
        viewPermission: CHEQUE_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/electronic-wallets',
        labelKey: 'shell.nav.items.electronicWallets',
        viewPermission: ELECTRONIC_WALLET_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/reconciliation',
        labelKey: 'shell.nav.items.treasuryReconciliation',
        viewPermission: TRANSACTION_PERMISSIONS.view,
      },
    ],
  },
  {
    id: 'hr',
    labelKey: 'shell.nav.sections.hr',
    items: [
      { path: '/app/hr/dashboard', labelKey: 'shell.nav.items.hrDashboard' },
      moduleDashboardNav('/app/hr/management-dashboard', 'shell.nav.items.hrManagementDashboard'),
      {
        path: '/app/hr/departments',
        labelKey: 'shell.nav.items.departments',
        viewPermissions: DEPARTMENT_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/job-titles',
        labelKey: 'jobTitleManagement.navLabel',
        viewPermissions: JOB_TITLE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/employees',
        labelKey: 'shell.nav.items.employees',
        viewPermissions: EMPLOYEE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/attendance',
        labelKey: 'shell.nav.items.hrAttendance',
        viewPermissions: ATTENDANCE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/attendance-imports',
        labelKey: 'shell.nav.items.hrAttendanceImports',
        viewPermissions: ATTENDANCE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/attendance-reports',
        labelKey: 'shell.nav.items.hrAttendanceReports',
        viewPermissions: ATTENDANCE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/reports',
        labelKey: 'shell.nav.items.hrReports',
        viewPermissions: HR_REPORT_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/leave-requests',
        labelKey: 'shell.nav.items.leaveRequests',
        viewPermissions: LEAVE_REQUEST_NAV_PERMISSION_ALIASES_FOR_HR,
      },
      {
        path: '/app/hr/leave-types',
        labelKey: 'shell.nav.items.leaveTypes',
        viewPermissions: LEAVE_TYPE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/requests',
        labelKey: 'shell.nav.items.hrRequests',
        viewPermissions: HR_REQUEST_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/approvals',
        labelKey: 'shell.nav.items.hrApprovals',
        viewPermissions: HR_APPROVAL_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/public-holidays',
        labelKey: 'shell.nav.items.publicHolidays',
        viewPermissions: HR_PUBLIC_HOLIDAY_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/leave-balances',
        labelKey: 'shell.nav.items.leaveBalances',
        viewPermissions: LEAVE_REQUEST_NAV_PERMISSION_ALIASES_FOR_HR,
      },
      {
        path: '/app/hr/payroll',
        labelKey: 'shell.nav.items.hrSalaries',
        viewPermissions: PAYROLL_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/performance',
        labelKey: 'shell.nav.items.hrPerformance',
        viewPermission: 'hr.performance.view',
      },
      {
        path: '/app/hr/training',
        labelKey: 'shell.nav.items.hrTraining',
        viewPermission: 'hr.training.view',
      },
      {
        path: '/app/hr/legal',
        labelKey: 'shell.nav.items.hrLegal',
        viewPermissions: LEGAL_RECORDS_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/org-chart',
        labelKey: 'shell.nav.items.hrOrgChart',
        viewPermission: 'hr.org-chart.view',
      },
      {
        path: '/app/hr/settings',
        labelKey: 'shell.nav.items.hrSettings',
        viewPermissions: HR_SETTINGS_NAV_PERMISSION_ALIASES,
      },
    ],
  },
  {
    id: 'finance',
    labelKey: 'shell.nav.sections.finance',
    items: [
      { path: '/app/finance-invoices', labelKey: 'shell.nav.items.financeInvoices' },
      moduleDashboardNav('/app/reports/dashboard'),
      {
        path: '/app/reports',
        labelKey: 'shell.nav.items.reports',
        viewPermissions: REPORTS_NAV_PERMISSION_ALIASES,
      },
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

  if (item.excludeActiveUrlPatterns?.some((pattern) => pattern.test(u))) {
    return false;
  }

  if (item.activeUrlPatterns?.some((pattern) => pattern.test(u))) {
    return true;
  }

  const p = normalizeUrlPath(item.path);
  if (item.exact) {
    return u === p;
  }
  return u === p || u.startsWith(`${p}/`);
}

export function findSectionIdForUrl(url: string): string | null {
  const normalized = normalizeUrlPath(url);
  if (normalized === '/app/projects' || normalized.startsWith('/app/projects/')) {
    return 'projects';
  }
  if (normalized === '/app/crm' || normalized.startsWith('/app/crm/')) {
    return 'crm';
  }
  if (normalized === '/app/manufacturing' || normalized.startsWith('/app/manufacturing/')) {
    return 'manufacturing';
  }
  if (normalized === '/app/mro' || normalized.startsWith('/app/mro/')) {
    return 'mro';
  }

  for (const section of SHELL_NAV_SECTIONS) {
    for (const item of section.items) {
      if (urlMatchesNavItem(url, item)) {
        return section.id;
      }
    }
  }
  return null;
}
