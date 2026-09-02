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
import { INVENTORY_IN_TRANSIT_VIEW_PERMISSION_ALIASES } from '../../core/inventory/inventory-in-transit-permissions';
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
  PROJECT_CHANGE_REQUEST_PERMISSIONS,
  PROJECT_COST_CATEGORY_PERMISSIONS,
  PROJECT_PERMISSIONS,
  PROJECT_PROGRESS_CLAIM_PERMISSIONS,
  PROJECT_SUBCONTRACT_PERMISSIONS,
  PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS,
  PROJECT_SUMMARY_PERMISSIONS,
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
      { path: '/app', labelKey: 'shell.nav.items.dashboard', exact: true, icon: 'dashboard' },
      { path: '/app/organization', labelKey: 'shell.nav.items.organizationProfile', icon: 'corporate_fare' },
      { path: '/app/branches', labelKey: 'shell.nav.items.branchManagement', icon: 'store' },
      {
        path: '/app/tax-rates',
        labelKey: 'shell.nav.items.taxRateManagement',
        icon: 'percent',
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
    items: [{ path: '/app/partners', labelKey: 'shell.nav.items.partners', icon: 'handshake' }, moduleDashboardNav('/app/partners/dashboard')],
  },
  {
    id: 'settings',
    labelKey: 'shell.nav.sections.settings',
    items: [
      {
        path: '/app/general-settings',
        labelKey: 'shell.nav.items.generalSettings',
        icon: 'tune',
        viewPermission: 'Core.Settings.View',
      },
      {
        path: '/app/database-backup-settings',
        labelKey: 'shell.nav.items.databaseBackupSettings',
        icon: 'backup',
        viewPermission: 'Core.Settings.View',
      },
      { path: '/app/sequences', labelKey: 'shell.nav.items.sequences', icon: 'format_list_numbered' },
      {
        path: '/app/print-templates',
        labelKey: 'shell.nav.items.printTemplates',
        icon: 'print',
        viewPermission: 'Core.PrintTemplate.View',
      },
      {
        path: '/app/audit-log',
        labelKey: 'shell.nav.items.auditLog',
        icon: 'history',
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
      { path: '/app/inventory/balances', labelKey: 'shell.nav.items.inventoryBalances', icon: 'inventory_2' },
      {
        path: '/app/inventory/mrp-shortages',
        labelKey: 'shell.nav.items.inventoryMrpShortages',
        icon: 'production_quantity_limits',
        viewPermission: MANUFACTURING_REPORT_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/movements',
        labelKey: 'shell.nav.items.inventoryMovements',
        icon: 'swap_horiz',
        viewPermission: INVENTORY_MOVEMENT_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/item-ledger',
        labelKey: 'shell.nav.items.inventoryItemLedger',
        icon: 'receipt_long',
        viewPermission: INVENTORY_MOVEMENT_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/batches',
        labelKey: 'shell.nav.items.inventoryBatches',
        icon: 'layers',
        viewPermission: INVENTORY_BATCH_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/opening-balances',
        labelKey: 'shell.nav.items.inventoryOpeningBalances',
        icon: 'playlist_add',
        viewPermission: INVENTORY_BALANCE_PERMISSIONS.create,
      },
      {
        path: '/app/inventory/write-offs',
        labelKey: 'shell.nav.items.inventoryWriteOffs',
        icon: 'delete_sweep',
      },
      {
        path: '/app/inventory/transfers',
        labelKey: 'shell.nav.items.inventoryTransfers',
        icon: 'sync_alt',
        viewPermission: INVENTORY_TRANSFER_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/transfer-lines',
        labelKey: 'shell.nav.items.inventoryTransferLines',
        icon: 'format_list_bulleted',
        viewPermission: INVENTORY_TRANSFER_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/pending-transfer-receipt',
        labelKey: 'shell.nav.items.inventoryPendingTransferReceipt',
        icon: 'local_shipping',
        viewPermissions: INVENTORY_IN_TRANSIT_VIEW_PERMISSION_ALIASES,
      },
      {
        path: '/app/inventory/stock-requests',
        labelKey: 'shell.nav.items.stockRequests',
        icon: 'assignment',
        viewPermission: STOCK_REQUEST_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/discrepancies',
        labelKey: 'shell.nav.items.discrepancies',
        icon: 'difference',
        viewPermission: INVENTORY_DISCREPANCY_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/count-sessions',
        labelKey: 'shell.nav.items.inventoryCountSessions',
        icon: 'fact_check',
        viewPermissions: INVENTORY_COUNT_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/inventory/serial-numbers',
        labelKey: 'shell.nav.items.inventorySerialNumbers',
        icon: 'qr_code_2',
        viewPermissions: INVENTORY_SERIAL_VIEW_PERMISSION_ALIASES,
      },
      {
        path: '/app/inventory/serial-trace',
        labelKey: 'shell.nav.items.inventorySerialTrace',
        icon: 'timeline',
        viewPermissions: INVENTORY_SERIAL_VIEW_PERMISSION_ALIASES,
      },
      {
        path: '/app/inventory/maintenance-history',
        labelKey: 'shell.nav.items.maintenanceInventoryHistory',
        icon: 'history',
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/maintenance-in-service-products',
        labelKey: 'shell.nav.items.maintenanceInServiceByProduct',
        icon: 'build_circle',
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/inventory/maintenance-in-service-serials',
        labelKey: 'shell.nav.items.maintenanceInServiceBySerial',
        icon: 'home_repair_service',
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
      { path: '/app/products/products', labelKey: 'shell.nav.items.productCatalog', icon: 'inventory' },
      { path: '/app/inventory-warehouses', labelKey: 'shell.nav.items.inventoryWarehouses', icon: 'warehouse' },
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
        icon: 'assignment',
        viewPermission: PURCHASE_REQUEST_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/orders',
        labelKey: 'shell.nav.items.purchaseOrders',
        icon: 'shopping_cart',
        viewPermission: PURCHASE_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/goods-receipts',
        labelKey: 'shell.nav.items.goodsReceipts',
        icon: 'local_shipping',
        viewPermission: PURCHASE_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/rfqs',
        labelKey: 'shell.nav.items.rfqs',
        icon: 'request_quote',
        viewPermission: PURCHASE_REQUEST_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/invoices',
        labelKey: 'shell.nav.items.purchaseInvoices',
        icon: 'receipt_long',
        viewPermission: PURCHASE_INVOICE_PERMISSIONS.view,
      },
      {
        path: '/app/purchases/returns',
        labelKey: 'shell.nav.items.purchaseReturns',
        icon: 'keyboard_return',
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
        icon: 'receipt',
        viewPermission: SALES_INVOICE_PERMISSIONS.view,
      },
      {
        path: '/app/sales/returns',
        labelKey: 'shell.nav.items.salesReturns',
        icon: 'keyboard_return',
        viewPermission: SALES_RETURN_PERMISSIONS.view,
      },
      {
        path: '/app/sales/pos',
        labelKey: 'shell.nav.items.salesPos',
        icon: 'point_of_sale',
        viewPermission: SALES_INVOICE_PERMISSIONS.create,
      },
      {
        path: '/app/sales/shifts',
        labelKey: 'shell.nav.items.posShifts',
        icon: 'schedule',
        viewPermission: SALES_INVOICE_PERMISSIONS.create,
      },
      {
        path: '/app/sales/quotations',
        labelKey: 'shell.nav.items.salesQuotations',
        icon: 'description',
        viewPermission: SALES_QUOTATION_PERMISSIONS.view,
      },
      {
        path: '/app/sales/representatives',
        labelKey: 'shell.nav.items.salesRepresentatives',
        icon: 'badge',
        viewPermission: SALES_INVOICE_PERMISSIONS.view,
      },
      {
        path: '/app/sales/settings',
        labelKey: 'shell.nav.items.salesSettings',
        icon: 'settings',
        viewPermissions: [
          SALES_INVOICE_PERMISSIONS.view,
          'Core.DeviceSettings.View',
          'core.device-settings.view',
        ],
      },
      {
        path: '/app/sales/pos-settings',
        labelKey: 'shell.nav.items.posSettings',
        icon: 'point_of_sale',
        viewPermission: 'Core.Settings.View',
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
        excludeActiveUrlPatterns: [/^\/app\/projects\/wbs-gantt(\/|$)/, /^\/app\/projects\/my-tasks(\/|$)/, /^\/app\/projects\/my-timesheet(\/|$)/, /^\/app\/projects\/timesheet-approval(\/|$)/, /^\/app\/projects\/resource-capacity-planning(\/|$)/, /^\/app\/projects\/budget-setup(\/|$)/, /^\/app\/projects\/budget-vs-actual-committed(\/|$)/, /^\/app\/projects\/subcontract-agreements(\/|$)/, /^\/app\/projects\/change-orders(\/|$)/, /^\/app\/projects\/subcontract-valuations(\/|$)/, /^\/app\/projects\/progress-billing(\/|$)/, /^\/app\/projects\/poc-schedule(\/|$)/, /^\/app\/projects\/evm(\/|$)/, /^\/app\/projects\/contract-asset-liability(\/|$)/, /^\/app\/projects\/project-settings(\/|$)/],
      },
      {
        path: '/app/projects/budget-setup',
        labelKey: 'shell.nav.items.projectsBudgetSetup',
        icon: 'account_balance_wallet',
        viewPermission: PROJECT_BUDGET_LINE_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/budget-setup(\/|$)/],
      },
      {
        path: '/app/projects/budget-vs-actual-committed',
        labelKey: 'shell.nav.items.projectsBudgetVsActualReport',
        icon: 'analytics',
        viewPermissions: [PROJECT_SUMMARY_PERMISSIONS.view, PROJECT_PERMISSIONS.view],
        activeUrlPatterns: [/^\/app\/projects\/budget-vs-actual-committed(\/|$)/],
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
      {
        path: '/app/projects/subcontract-agreements',
        labelKey: 'shell.nav.items.projectsSubcontractAgreements',
        icon: 'handshake',
        viewPermission: PROJECT_SUBCONTRACT_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/subcontract-agreements(\/|$)/],
      },
      {
        path: '/app/projects/change-orders',
        labelKey: 'shell.nav.items.projectsChangeOrders',
        icon: 'edit_note',
        viewPermission: PROJECT_CHANGE_REQUEST_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/change-orders(\/|$)/],
      },
      {
        path: '/app/projects/subcontract-valuations',
        labelKey: 'shell.nav.items.projectsSubcontractValuations',
        icon: 'request_quote',
        viewPermission: PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/subcontract-valuations(\/|$)/],
      },
      {
        path: '/app/projects/progress-billing',
        labelKey: 'shell.nav.items.projectsProgressBilling',
        icon: 'receipt_long',
        viewPermission: PROJECT_PROGRESS_CLAIM_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/progress-billing(\/|$)/],
      },
      {
        path: '/app/projects/poc-schedule',
        labelKey: 'shell.nav.items.projectsPocSchedule',
        icon: 'trending_up',
        viewPermissions: [PROJECT_SUMMARY_PERMISSIONS.view, PROJECT_PERMISSIONS.view],
        activeUrlPatterns: [/^\/app\/projects\/poc-schedule(\/|$)/],
      },
      {
        path: '/app/projects/evm',
        labelKey: 'shell.nav.items.projectsEvm',
        icon: 'monitoring',
        viewPermissions: [PROJECT_SUMMARY_PERMISSIONS.view, PROJECT_PERMISSIONS.view],
        activeUrlPatterns: [/^\/app\/projects\/evm(\/|$)/],
      },
      {
        path: '/app/projects/contract-asset-liability',
        labelKey: 'shell.nav.items.projectsContractAssetLiability',
        icon: 'balance',
        viewPermissions: [PROJECT_SUMMARY_PERMISSIONS.view, PROJECT_PERMISSIONS.view],
        activeUrlPatterns: [/^\/app\/projects\/contract-asset-liability(\/|$)/],
      },
      {
        path: '/app/projects/project-settings',
        labelKey: 'shell.nav.items.projectsSettings',
        icon: 'settings',
        viewPermission: PROJECT_COST_CATEGORY_PERMISSIONS.view,
        activeUrlPatterns: [/^\/app\/projects\/project-settings(\/|$)/],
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
        icon: 'dashboard',
        exact: true,
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/maintenance/work-orders',
        labelKey: 'shell.nav.items.maintenanceWorkOrders',
        icon: 'handyman',
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/maintenance/integration-sales',
        labelKey: 'shell.nav.items.maintenanceIntegrationSales',
        icon: 'link',
        viewPermission: MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
      },
      {
        path: '/app/maintenance/years',
        labelKey: 'shell.nav.items.maintenanceYears',
        icon: 'calendar_today',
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
      { path: '/app/products/products', labelKey: 'shell.nav.items.productCatalog', icon: 'inventory_2' },
      {
        path: '/app/products/units',
        labelKey: 'shell.nav.items.units',
        icon: 'straighten',
        viewPermission: 'Catalog.Unit.View',
      },
      {
        path: '/app/products/brands',
        labelKey: 'shell.nav.items.brands',
        icon: 'verified',
        viewPermission: 'Catalog.Brand.View',
      },
      {
        path: '/app/products/categories',
        labelKey: 'shell.nav.items.categories',
        icon: 'category',
        viewPermission: 'Catalog.Category.View',
      },
      {
        path: '/app/products/price-lists',
        labelKey: 'shell.nav.items.priceLists',
        icon: 'sell',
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
        icon: 'calendar_month',
        viewPermission: 'Accounting.FiscalYear.View',
      },
      {
        path: '/app/cost-centers',
        labelKey: 'shell.nav.items.costCenters',
        icon: 'hub',
        viewPermission: 'Accounting.CostCenter.View',
      },
      {
        path: '/app/fixed-assets',
        labelKey: 'shell.nav.items.fixedAssetsDashboard',
        icon: 'real_estate_agent',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
      },
      {
        path: '/app/fixed-assets/categories',
        labelKey: 'shell.nav.items.fixedAssetsCategories',
        icon: 'folder',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
      },
      {
        path: '/app/fixed-assets/register',
        labelKey: 'shell.nav.items.fixedAssetsRegister',
        icon: 'list_alt',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
      },
      {
        path: '/app/fixed-assets/depreciation',
        labelKey: 'shell.nav.items.fixedAssetsDepreciation',
        icon: 'trending_down',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
      },
      {
        path: '/app/fixed-assets/reports/asset-register',
        labelKey: 'shell.nav.items.fixedAssetsReport',
        icon: 'summarize',
        viewPermission: FIXED_ASSETS_ASSET_PERMISSIONS.view,
      },
      {
        path: '/app/chart-of-accounts',
        labelKey: 'shell.nav.items.chartOfAccounts',
        icon: 'account_tree',
        viewPermission: 'Accounting.Account.View',
      },
      {
        path: '/app/journal-entries',
        labelKey: 'shell.nav.items.journalEntries',
        icon: 'book',
        viewPermission: 'accounting.journal.view',
      },
      {
        path: '/app/accounting-reports',
        labelKey: 'shell.nav.items.accountingReports',
        icon: 'assessment',
        viewPermission: 'accounting.journal.view',
      },
      {
        path: '/app/accounting-settings',
        labelKey: 'shell.nav.items.accountingSettings',
        icon: 'settings',
        viewPermission: 'accounting.setting.view',
      },
      {
        path: '/app/document-accounting-mappings',
        labelKey: 'shell.nav.items.documentAccountingMappings',
        icon: 'link',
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
        icon: 'savings',
        viewPermission: 'Treasury.Safe.View',
      },
      {
        path: '/app/treasury/bank-accounts',
        labelKey: 'shell.nav.items.bankAccounts',
        icon: 'account_balance',
        viewPermission: BANK_ACCOUNT_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/expense-categories',
        labelKey: 'shell.nav.items.expenseCategories',
        icon: 'category',
        viewPermission: EXPENSE_CATEGORY_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/expenses',
        labelKey: 'shell.nav.items.expenses',
        icon: 'payments',
        viewPermission: EXPENSE_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/transactions',
        labelKey: 'shell.nav.items.transactions',
        icon: 'swap_horiz',
        viewPermission: TRANSACTION_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/invoice-payments',
        labelKey: 'shell.nav.items.invoicePayments',
        icon: 'paid',
        viewPermission: INVOICE_PAYMENT_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/cheques/receivable',
        labelKey: 'shell.nav.items.chequesReceivable',
        icon: 'account_balance_wallet',
        viewPermission: CHEQUE_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/cheques/payable',
        labelKey: 'shell.nav.items.chequesPayable',
        icon: 'payments',
        viewPermission: CHEQUE_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/electronic-wallets',
        labelKey: 'shell.nav.items.electronicWallets',
        icon: 'wallet',
        viewPermission: ELECTRONIC_WALLET_PERMISSIONS.view,
      },
      {
        path: '/app/treasury/reconciliation',
        labelKey: 'shell.nav.items.treasuryReconciliation',
        icon: 'compare_arrows',
        viewPermission: TRANSACTION_PERMISSIONS.view,
      },
    ],
  },
  {
    id: 'hr',
    labelKey: 'shell.nav.sections.hr',
    items: [
      { path: '/app/hr/dashboard', labelKey: 'shell.nav.items.hrDashboard', icon: 'home' },
      moduleDashboardNav('/app/hr/management-dashboard', 'shell.nav.items.hrManagementDashboard'),
      {
        path: '/app/hr/departments',
        labelKey: 'shell.nav.items.departments',
        icon: 'corporate_fare',
        viewPermissions: DEPARTMENT_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/job-titles',
        labelKey: 'jobTitleManagement.navLabel',
        icon: 'work',
        viewPermissions: JOB_TITLE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/employees',
        labelKey: 'shell.nav.items.employees',
        icon: 'badge',
        viewPermissions: EMPLOYEE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/attendance',
        labelKey: 'shell.nav.items.hrAttendance',
        icon: 'event_available',
        viewPermissions: ATTENDANCE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/attendance-imports',
        labelKey: 'shell.nav.items.hrAttendanceImports',
        icon: 'upload_file',
        viewPermissions: ATTENDANCE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/attendance-reports',
        labelKey: 'shell.nav.items.hrAttendanceReports',
        icon: 'analytics',
        viewPermissions: ATTENDANCE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/reports',
        labelKey: 'shell.nav.items.hrReports',
        icon: 'summarize',
        viewPermissions: HR_REPORT_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/leave-requests',
        labelKey: 'shell.nav.items.leaveRequests',
        icon: 'event_busy',
        viewPermissions: LEAVE_REQUEST_NAV_PERMISSION_ALIASES_FOR_HR,
      },
      {
        path: '/app/hr/leave-types',
        labelKey: 'shell.nav.items.leaveTypes',
        icon: 'category',
        viewPermissions: LEAVE_TYPE_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/requests',
        labelKey: 'shell.nav.items.hrRequests',
        icon: 'inbox',
        viewPermissions: HR_REQUEST_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/approvals',
        labelKey: 'shell.nav.items.hrApprovals',
        icon: 'task_alt',
        viewPermissions: HR_APPROVAL_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/public-holidays',
        labelKey: 'shell.nav.items.publicHolidays',
        icon: 'celebration',
        viewPermissions: HR_PUBLIC_HOLIDAY_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/leave-balances',
        labelKey: 'shell.nav.items.leaveBalances',
        icon: 'event_repeat',
        viewPermissions: LEAVE_REQUEST_NAV_PERMISSION_ALIASES_FOR_HR,
      },
      {
        path: '/app/hr/payroll',
        labelKey: 'shell.nav.items.hrSalaries',
        icon: 'paid',
        viewPermissions: PAYROLL_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/performance',
        labelKey: 'shell.nav.items.hrPerformance',
        icon: 'monitoring',
        viewPermission: 'hr.performance.view',
      },
      {
        path: '/app/hr/training',
        labelKey: 'shell.nav.items.hrTraining',
        icon: 'school',
        viewPermission: 'hr.training.view',
      },
      {
        path: '/app/hr/legal',
        labelKey: 'shell.nav.items.hrLegal',
        icon: 'gavel',
        viewPermissions: LEGAL_RECORDS_NAV_PERMISSION_ALIASES,
      },
      {
        path: '/app/hr/org-chart',
        labelKey: 'shell.nav.items.hrOrgChart',
        icon: 'account_tree',
        viewPermission: 'hr.org-chart.view',
      },
      {
        path: '/app/hr/settings',
        labelKey: 'shell.nav.items.hrSettings',
        icon: 'settings',
        viewPermissions: HR_SETTINGS_NAV_PERMISSION_ALIASES,
      },
    ],
  },
  {
    id: 'finance',
    labelKey: 'shell.nav.sections.finance',
    items: [
      { path: '/app/finance-invoices', labelKey: 'shell.nav.items.financeInvoices', icon: 'receipt_long' },
      moduleDashboardNav('/app/reports/dashboard'),
      {
        path: '/app/reports',
        labelKey: 'shell.nav.items.reports',
        icon: 'assessment',
        viewPermissions: REPORTS_NAV_PERMISSION_ALIASES,
      },
    ],
  },
  {
    id: 'identity',
    labelKey: 'shell.nav.sections.identity',
    items: [
      { path: '/app/user-management', labelKey: 'shell.nav.items.userManagement', icon: 'manage_accounts' },
      { path: '/app/role-management', labelKey: 'shell.nav.items.roleManagement', icon: 'admin_panel_settings' },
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
