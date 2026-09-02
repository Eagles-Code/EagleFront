import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { guestGuard } from './core/auth/guest.guard';

const loadDashboardHome = () =>
  import('./features/shell/dashboard-home.component').then((m) => m.DashboardHomeComponent);

const moduleDashboardRoute = (path: string, moduleKey: string) => ({
  path,
  loadComponent: loadDashboardHome,
  data: { moduleKey },
});

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'change-password',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/auth/change-password/change-password.component').then((m) => m.ChangePasswordComponent),
  },
  {
    path: 'app',
    canActivate: [authGuard],
    loadComponent: () => import('./features/shell/shell.component').then((m) => m.ShellComponent),
    children: [
      {
        path: '',
        loadComponent: loadDashboardHome,
      },
      moduleDashboardRoute('sales/dashboard', 'sales'),
      moduleDashboardRoute('purchases/dashboard', 'purchasing'),
      moduleDashboardRoute('inventory/dashboard', 'warehouse'),
      {
        path: 'hr/management-dashboard',
        loadComponent: () =>
          import('./features/hr/hr-management-dashboard/hr-management-dashboard.component').then(
            (m) => m.HrManagementDashboardComponent,
          ),
      },
      moduleDashboardRoute('projects/dashboard', 'projects'),
      moduleDashboardRoute('treasury/dashboard', 'treasury'),
      moduleDashboardRoute('chart-of-accounts/dashboard', 'accounting'),
      moduleDashboardRoute('products/dashboard', 'catalog'),
      moduleDashboardRoute('partners/dashboard', 'partners'),
      moduleDashboardRoute('audit-log/dashboard', 'platform'),
      moduleDashboardRoute('reports/dashboard', 'reports'),
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/shell/profile-page.component').then((m) => m.ProfilePageComponent),
      },
      {
        path: 'assistant',
        loadComponent: () =>
          import('./features/ai-assistant/ai-assistant-page/ai-assistant-page.component').then(
            (m) => m.AiAssistantPageComponent,
          ),
      },
      {
        path: 'organization',
        loadComponent: () =>
          import('./features/organization/organization-profile.component').then(
            (m) => m.OrganizationProfileComponent,
          ),
      },
      {
        path: 'print-templates',
        loadComponent: () =>
          import('./features/print-templates/print-templates-list.component').then(
            (m) => m.PrintTemplatesListComponent,
          ),
      },
      {
        path: 'print-templates/:publicId/design',
        loadComponent: () =>
          import('./features/print-templates/print-template-designer.component').then(
            (m) => m.PrintTemplateDesignerComponent,
          ),
      },
      {
        path: 'branches/new',
        loadComponent: () =>
          import('./features/branches/add-edit-branch/add-edit-branch.component').then((m) => m.AddEditBranchComponent),
      },
      {
        path: 'branches/:publicId/edit',
        loadComponent: () =>
          import('./features/branches/add-edit-branch/add-edit-branch.component').then((m) => m.AddEditBranchComponent),
      },
      {
        path: 'branches',
        loadComponent: () =>
          import('./features/branches/branch-management/branch-management.component').then(
            (m) => m.BranchManagementComponent,
          ),
      },
      {
        path: 'partners/new',
        loadComponent: () =>
          import('./features/partners/add-edit-partner/add-edit-partner.component').then(
            (m) => m.AddEditPartnerComponent,
          ),
      },
      {
        path: 'partners/:publicId/edit',
        loadComponent: () =>
          import('./features/partners/add-edit-partner/add-edit-partner.component').then(
            (m) => m.AddEditPartnerComponent,
          ),
      },
      {
        path: 'partners/:publicId',
        loadComponent: () =>
          import('./features/partners/partner-details/partner-details.component').then(
            (m) => m.PartnerDetailsComponent,
          ),
      },
      {
        path: 'partners',
        loadComponent: () =>
          import('./features/partners/partner-management/partner-management.component').then(
            (m) => m.PartnerManagementComponent,
          ),
      },
      {
        path: 'purchases/orders/new',
        loadComponent: () =>
          import(
            './features/purchases/purchase-orders/add-edit-purchase-order/add-edit-purchase-order.component'
          ).then((m) => m.AddEditPurchaseOrderComponent),
      },
      {
        path: 'purchases/orders/:publicId/edit',
        loadComponent: () =>
          import(
            './features/purchases/purchase-orders/add-edit-purchase-order/add-edit-purchase-order.component'
          ).then((m) => m.AddEditPurchaseOrderComponent),
      },
      {
        path: 'purchases/orders/:publicId',
        loadComponent: () =>
          import(
            './features/purchases/purchase-orders/purchase-order-detail/purchase-order-detail.component'
          ).then((m) => m.PurchaseOrderDetailComponent),
      },
      {
        path: 'purchases/orders',
        loadComponent: () =>
          import(
            './features/purchases/purchase-orders/purchase-order-management/purchase-order-management.component'
          ).then((m) => m.PurchaseOrderManagementComponent),
      },
      {
        path: 'purchases/invoices/new',
        loadComponent: () =>
          import(
            './features/purchases/purchase-invoices/add-edit-purchase-invoice/add-edit-purchase-invoice.component'
          ).then((m) => m.AddEditPurchaseInvoiceComponent),
      },
      {
        path: 'purchases/invoices/:publicId/edit',
        loadComponent: () =>
          import(
            './features/purchases/purchase-invoices/add-edit-purchase-invoice/add-edit-purchase-invoice.component'
          ).then((m) => m.AddEditPurchaseInvoiceComponent),
      },
      {
        path: 'purchases/invoices/:publicId',
        loadComponent: () =>
          import(
            './features/purchases/purchase-invoices/purchase-invoice-detail/purchase-invoice-detail.component'
          ).then((m) => m.PurchaseInvoiceDetailComponent),
      },
      {
        path: 'purchases/invoices',
        loadComponent: () =>
          import(
            './features/purchases/purchase-invoices/purchase-invoice-management/purchase-invoice-management.component'
          ).then((m) => m.PurchaseInvoiceManagementComponent),
      },
      {
        path: 'purchases/returns/new',
        loadComponent: () =>
          import(
            './features/purchases/purchase-returns/add-edit-purchase-return/add-edit-purchase-return.component'
          ).then((m) => m.AddEditPurchaseReturnComponent),
      },
      {
        path: 'purchases/returns/:publicId/edit',
        loadComponent: () =>
          import(
            './features/purchases/purchase-returns/add-edit-purchase-return/add-edit-purchase-return.component'
          ).then((m) => m.AddEditPurchaseReturnComponent),
      },
      {
        path: 'purchases/returns/:publicId/post',
        loadComponent: () =>
          import('./features/purchases/purchase-returns/purchase-return-post/purchase-return-post.component').then(
            (m) => m.PurchaseReturnPostComponent,
          ),
      },
      {
        path: 'purchases/returns/:publicId',
        loadComponent: () =>
          import(
            './features/purchases/purchase-returns/purchase-return-detail/purchase-return-detail.component'
          ).then((m) => m.PurchaseReturnDetailComponent),
      },
      {
        path: 'purchases/returns',
        loadComponent: () =>
          import(
            './features/purchases/purchase-returns/purchase-return-management/purchase-return-management.component'
          ).then((m) => m.PurchaseReturnManagementComponent),
      },
      {
        path: 'purchases/goods-receipts/new',
        loadComponent: () =>
          import(
            './features/purchases/goods-receipts/add-edit-goods-receipt/add-edit-goods-receipt.component'
          ).then((m) => m.AddEditGoodsReceiptComponent),
      },
      {
        path: 'purchases/goods-receipts/:publicId',
        loadComponent: () =>
          import(
            './features/purchases/goods-receipts/goods-receipt-detail/goods-receipt-detail.component'
          ).then((m) => m.GoodsReceiptDetailComponent),
      },
      {
        path: 'purchases/goods-receipts',
        loadComponent: () =>
          import(
            './features/purchases/goods-receipts/goods-receipt-management/goods-receipt-management.component'
          ).then((m) => m.GoodsReceiptManagementComponent),
      },
      {
        path: 'purchases/rfqs/new',
        loadComponent: () =>
          import('./features/purchases/rfqs/add-edit-rfq/add-edit-rfq.component').then(
            (m) => m.AddEditRfqComponent,
          ),
      },
      {
        path: 'purchases/rfqs/:publicId',
        loadComponent: () =>
          import('./features/purchases/rfqs/rfq-detail/rfq-detail.component').then(
            (m) => m.RfqDetailComponent,
          ),
      },
      {
        path: 'purchases/rfqs',
        loadComponent: () =>
          import('./features/purchases/rfqs/rfq-management/rfq-management.component').then(
            (m) => m.RfqManagementComponent,
          ),
      },
      {
        path: 'purchases/requests/new',
        loadComponent: () =>
          import(
            './features/purchases/purchase-requests/add-edit-purchase-request/add-edit-purchase-request.component'
          ).then((m) => m.AddEditPurchaseRequestComponent),
      },
      {
        path: 'purchases/requests/:publicId/edit',
        loadComponent: () =>
          import(
            './features/purchases/purchase-requests/add-edit-purchase-request/add-edit-purchase-request.component'
          ).then((m) => m.AddEditPurchaseRequestComponent),
      },
      {
        path: 'purchases/requests/:publicId',
        loadComponent: () =>
          import(
            './features/purchases/purchase-requests/purchase-request-detail/purchase-request-detail.component'
          ).then((m) => m.PurchaseRequestDetailComponent),
      },
      {
        path: 'purchases/requests',
        loadComponent: () =>
          import(
            './features/purchases/purchase-requests/purchase-request-management/purchase-request-management.component'
          ).then((m) => m.PurchaseRequestManagementComponent),
      },
      {
        path: 'sales/invoices/new',
        loadComponent: () =>
          import(
            './features/sales/sales-invoices/add-edit-sales-invoice/add-edit-sales-invoice.component'
          ).then((m) => m.AddEditSalesInvoiceComponent),
      },
      {
        path: 'sales/invoices/:publicId/edit',
        loadComponent: () =>
          import(
            './features/sales/sales-invoices/add-edit-sales-invoice/add-edit-sales-invoice.component'
          ).then((m) => m.AddEditSalesInvoiceComponent),
      },
      {
        path: 'sales/invoices/:publicId/post',
        loadComponent: () =>
          import('./features/sales/sales-invoices/sales-invoice-post/sales-invoice-post.component').then(
            (m) => m.SalesInvoicePostComponent,
          ),
      },
      {
        path: 'sales/invoices/:publicId',
        loadComponent: () =>
          import(
            './features/sales/sales-invoices/sales-invoice-detail/sales-invoice-detail.component'
          ).then((m) => m.SalesInvoiceDetailComponent),
      },
      {
        path: 'sales/invoices',
        loadComponent: () =>
          import(
            './features/sales/sales-invoices/sales-invoice-management/sales-invoice-management.component'
          ).then((m) => m.SalesInvoiceManagementComponent),
      },
      {
        path: 'sales/returns/new',
        loadComponent: () =>
          import(
            './features/sales/sales-returns/add-edit-sales-return/add-edit-sales-return.component'
          ).then((m) => m.AddEditSalesReturnComponent),
      },
      {
        path: 'sales/returns/:publicId/edit',
        loadComponent: () =>
          import(
            './features/sales/sales-returns/add-edit-sales-return/add-edit-sales-return.component'
          ).then((m) => m.AddEditSalesReturnComponent),
      },
      {
        path: 'sales/returns/:publicId/post',
        loadComponent: () =>
          import('./features/sales/sales-returns/sales-return-post/sales-return-post.component').then(
            (m) => m.SalesReturnPostComponent,
          ),
      },
      {
        path: 'sales/returns/:publicId',
        loadComponent: () =>
          import(
            './features/sales/sales-returns/sales-return-detail/sales-return-detail.component'
          ).then((m) => m.SalesReturnDetailComponent),
      },
      {
        path: 'sales/returns',
        loadComponent: () =>
          import(
            './features/sales/sales-returns/sales-return-management/sales-return-management.component'
          ).then((m) => m.SalesReturnManagementComponent),
      },
      {
        path: 'sales/pos',
        loadComponent: () =>
          import('./features/sales/sales-pos/sales-pos.component').then((m) => m.SalesPosComponent),
      },
      {
        path: 'sales/shifts',
        loadComponent: () =>
          import('./features/sales/sales-pos-shifts-management/sales-pos-shifts-management.component').then(
            (m) => m.SalesPosShiftsManagementComponent,
          ),
      },
      {
        path: 'general-settings',
        loadComponent: () =>
          import('./features/general-settings/general-settings.component').then((m) => m.GeneralSettingsComponent),
      },
      {
        path: 'database-backup-settings',
        loadComponent: () =>
          import('./features/database-backup/database-backup-settings.component').then(
            (m) => m.DatabaseBackupSettingsComponent,
          ),
      },
      {
        path: 'sales/pos-settings',
        loadComponent: () =>
          import('./features/sales/pos-settings/pos-settings.component').then((m) => m.PosSettingsComponent),
      },
      {
        path: 'sales/settings',
        loadComponent: () =>
          import('./features/sales/sales-settings/sales-settings.component').then(
            (m) => m.SalesSettingsComponent,
          ),
      },
      {
        path: 'sales/quotations/new',
        loadComponent: () =>
          import(
            './features/sales/sales-quotations/add-edit-sales-quotation/add-edit-sales-quotation.component'
          ).then((m) => m.AddEditSalesQuotationComponent),
      },
      {
        path: 'sales/quotations/:publicId/edit',
        loadComponent: () =>
          import(
            './features/sales/sales-quotations/add-edit-sales-quotation/add-edit-sales-quotation.component'
          ).then((m) => m.AddEditSalesQuotationComponent),
      },
      {
        path: 'sales/quotations/:publicId',
        loadComponent: () =>
          import(
            './features/sales/sales-quotations/sales-quotation-detail/sales-quotation-detail.component'
          ).then((m) => m.SalesQuotationDetailComponent),
      },
      {
        path: 'sales/quotations',
        loadComponent: () =>
          import(
            './features/sales/sales-quotations/sales-quotation-management/sales-quotation-management.component'
          ).then((m) => m.SalesQuotationManagementComponent),
      },
      {
        path: 'sales/representatives',
        loadComponent: () =>
          import(
            './features/sales/sales-representatives/sales-representative-management/sales-representative-management.component'
          ).then((m) => m.SalesRepresentativeManagementComponent),
      },
      {
        path: 'crm',
        loadChildren: () => import('./features/crm/crm.routes').then((m) => m.CRM_ROUTES),
      },
      {
        path: 'manufacturing/boms/new',
        loadComponent: () =>
          import('./features/manufacturing/add-edit-bom/add-edit-bom.component').then(
            (m) => m.AddEditBomComponent,
          ),
      },
      {
        path: 'manufacturing/boms/:publicId/routing',
        loadComponent: () =>
          import('./features/manufacturing/bom-routing/bom-routing.component').then(
            (m) => m.BomRoutingComponent,
          ),
      },
      {
        path: 'manufacturing/boms/:publicId/edit',
        loadComponent: () =>
          import('./features/manufacturing/add-edit-bom/add-edit-bom.component').then(
            (m) => m.AddEditBomComponent,
          ),
      },
      {
        path: 'manufacturing/boms/:publicId',
        loadComponent: () =>
          import('./features/manufacturing/add-edit-bom/add-edit-bom.component').then(
            (m) => m.AddEditBomComponent,
          ),
      },
      {
        path: 'manufacturing/boms',
        loadComponent: () =>
          import('./features/manufacturing/bom-management/bom-management.component').then(
            (m) => m.BomManagementComponent,
          ),
      },
      {
        path: 'manufacturing/routing',
        loadComponent: () =>
          import('./features/manufacturing/bom-management/bom-management.component').then(
            (m) => m.BomManagementComponent,
          ),
        data: { routingHub: true },
      },
      {
        path: 'manufacturing/work-centers/new',
        loadComponent: () =>
          import('./features/manufacturing/add-edit-work-center/add-edit-work-center.component').then(
            (m) => m.AddEditWorkCenterComponent,
          ),
      },
      {
        path: 'manufacturing/work-centers/:publicId/edit',
        loadComponent: () =>
          import('./features/manufacturing/add-edit-work-center/add-edit-work-center.component').then(
            (m) => m.AddEditWorkCenterComponent,
          ),
      },
      {
        path: 'manufacturing/work-centers',
        loadComponent: () =>
          import('./features/manufacturing/work-center-management/work-center-management.component').then(
            (m) => m.WorkCenterManagementComponent,
          ),
      },
      {
        path: 'manufacturing/settings',
        loadComponent: () =>
          import('./features/manufacturing/manufacturing-settings/manufacturing-settings.component').then(
            (m) => m.ManufacturingSettingsComponent,
          ),
      },
      {
        path: 'manufacturing/reordering-rules/new',
        loadComponent: () =>
          import('./features/manufacturing/add-edit-reordering-rule/add-edit-reordering-rule.component').then(
            (m) => m.AddEditReorderingRuleComponent,
          ),
      },
      {
        path: 'manufacturing/production-dashboard',
        loadComponent: () =>
          import('./features/manufacturing/production-performance-dashboard/production-performance-dashboard.component').then(
            (m) => m.ProductionPerformanceDashboardComponent,
          ),
      },
      {
        path: 'manufacturing/variance-report',
        loadComponent: () =>
          import('./features/manufacturing/variance-report/variance-report.component').then(
            (m) => m.VarianceReportComponent,
          ),
      },
      {
        path: 'manufacturing/oee-report',
        loadComponent: () =>
          import('./features/manufacturing/oee-report/oee-report.component').then(
            (m) => m.OeeReportComponent,
          ),
      },
      {
        path: 'manufacturing/traceability-report',
        loadComponent: () =>
          import('./features/manufacturing/traceability-report/traceability-report.component').then(
            (m) => m.TraceabilityReportComponent,
          ),
      },
      {
        path: 'manufacturing/bom-cost-simulator',
        loadComponent: () =>
          import('./features/manufacturing/bom-cost-simulator/bom-cost-simulator.component').then(
            (m) => m.BomCostSimulatorComponent,
          ),
      },
      {
        path: 'manufacturing/material-issue',
        loadComponent: () =>
          import('./features/manufacturing/material-issue-hub/material-issue-hub.component').then(
            (m) => m.MaterialIssueHubComponent,
          ),
      },
      {
        path: 'manufacturing/production-receipt',
        loadComponent: () =>
          import('./features/manufacturing/production-receipt-hub/production-receipt-hub.component').then(
            (m) => m.ProductionReceiptHubComponent,
          ),
      },
      {
        path: 'manufacturing/production-operations',
        loadComponent: () =>
          import('./features/manufacturing/production-operations-hub/production-operations-hub.component').then(
            (m) => m.ProductionOperationsHubComponent,
          ),
      },
      {
        path: 'manufacturing/production-orders/:publicId/material-issue',
        loadComponent: () =>
          import('./features/manufacturing/material-issue/material-issue.component').then(
            (m) => m.MaterialIssueComponent,
          ),
      },
      {
        path: 'manufacturing/production-orders/:publicId/production-receipt',
        loadComponent: () =>
          import('./features/manufacturing/production-receipt/production-receipt.component').then(
            (m) => m.ProductionReceiptComponent,
          ),
      },
      {
        path: 'manufacturing/production-orders/new',
        loadComponent: () =>
          import('./features/manufacturing/production-order-wizard/production-order-wizard.component').then(
            (m) => m.ProductionOrderWizardComponent,
          ),
      },
      {
        path: 'manufacturing/production-orders/:publicId/edit',
        loadComponent: () =>
          import('./features/manufacturing/add-edit-production-order/add-edit-production-order.component').then(
            (m) => m.AddEditProductionOrderComponent,
          ),
      },
      {
        path: 'manufacturing/production-orders/:publicId',
        loadComponent: () =>
          import('./features/manufacturing/production-order-detail/production-order-detail.component').then(
            (m) => m.ProductionOrderDetailComponent,
          ),
      },
      {
        path: 'manufacturing/production-orders',
        loadComponent: () =>
          import('./features/manufacturing/production-order-management/production-order-management.component').then(
            (m) => m.ProductionOrderManagementComponent,
          ),
      },
      {
        path: 'manufacturing/reordering-rules/:publicId/edit',
        loadComponent: () =>
          import('./features/manufacturing/add-edit-reordering-rule/add-edit-reordering-rule.component').then(
            (m) => m.AddEditReorderingRuleComponent,
          ),
      },
      {
        path: 'manufacturing/reordering-rules',
        loadComponent: () =>
          import('./features/manufacturing/reordering-rule-management/reordering-rule-management.component').then(
            (m) => m.ReorderingRuleManagementComponent,
          ),
      },
      {
        path: 'maintenance/work-orders/new',
        loadComponent: () =>
          import('./features/maintenance/work-order-create/work-order-create.component').then(
            (m) => m.WorkOrderCreateComponent,
          ),
      },
      {
        path: 'maintenance/integration-sales',
        loadComponent: () =>
          import('./features/maintenance/maintenance-integration-sales/maintenance-integration-sales.component').then(
            (m) => m.MaintenanceIntegrationSalesComponent,
          ),
      },
      {
        path: 'maintenance/years',
        loadComponent: () =>
          import('./features/maintenance/maintenance-years/maintenance-years.component').then(
            (m) => m.MaintenanceYearsComponent,
          ),
      },
      {
        path: 'maintenance/work-orders/:publicId/teardown-log',
        loadComponent: () =>
          import('./features/maintenance/work-order-teardown-log/work-order-teardown-log.component').then(
            (m) => m.WorkOrderTeardownLogComponent,
          ),
      },
      {
        path: 'maintenance/work-orders/:publicId',
        loadComponent: () =>
          import('./features/maintenance/work-order-detail/work-order-detail.component').then(
            (m) => m.WorkOrderDetailComponent,
          ),
      },
      {
        path: 'maintenance/work-orders',
        loadComponent: () =>
          import(
            './features/maintenance/work-order-management/work-order-management.component'
          ).then((m) => m.WorkOrderManagementComponent),
      },
      {
        path: 'maintenance',
        loadComponent: () =>
          import('./features/maintenance/maintenance-dashboard/maintenance-dashboard.component').then(
            (m) => m.MaintenanceDashboardComponent,
          ),
      },
      {
        path: 'mro',
        loadComponent: () =>
          import('./features/mro/mro-dashboard/mro-dashboard.component').then(
            (m) => m.MroDashboardComponent,
          ),
      },
      {
        path: 'mro/disassembled-parts',
        loadComponent: () =>
          import('./features/mro/disassembled-parts-inventory/disassembled-parts-inventory.component').then(
            (m) => m.DisassembledPartsInventoryComponent,
          ),
      },
      {
        path: 'mro/settings/reason-codes',
        loadComponent: () =>
          import('./features/mro/teardown-reason-code-management/teardown-reason-code-management.component').then(
            (m) => m.TeardownReasonCodeManagementComponent,
          ),
      },
      {
        path: 'mro/teardown-orders/new',
        loadComponent: () =>
          import('./features/mro/teardown-order-form/teardown-order-form.component').then(
            (m) => m.TeardownOrderFormComponent,
          ),
      },
      {
        path: 'mro/teardown-orders/:publicId/edit',
        loadComponent: () =>
          import('./features/mro/teardown-order-form/teardown-order-form.component').then(
            (m) => m.TeardownOrderFormComponent,
          ),
      },
      {
        path: 'mro/teardown-orders/:publicId',
        loadComponent: () =>
          import('./features/mro/teardown-order-detail/teardown-order-detail.component').then(
            (m) => m.TeardownOrderDetailComponent,
          ),
      },
      {
        path: 'mro/teardown-orders',
        loadComponent: () =>
          import('./features/mro/teardown-order-management/teardown-order-management.component').then(
            (m) => m.TeardownOrderManagementComponent,
          ),
      },
      {
        path: 'mro/genealogy',
        loadComponent: () =>
          import('./features/mro/serial-genealogy/serial-genealogy.component').then(
            (m) => m.SerialGenealogyComponent,
          ),
      },
      {
        path: 'tax-rates/new',
        loadComponent: () =>
          import('./features/tax-rates/add-edit-tax-rate/add-edit-tax-rate.component').then(
            (m) => m.AddEditTaxRateComponent,
          ),
      },
      {
        path: 'tax-rates/:publicId/edit',
        loadComponent: () =>
          import('./features/tax-rates/add-edit-tax-rate/add-edit-tax-rate.component').then(
            (m) => m.AddEditTaxRateComponent,
          ),
      },
      {
        path: 'tax-rates/:publicId',
        loadComponent: () =>
          import('./features/tax-rates/tax-rate-details/tax-rate-details.component').then(
            (m) => m.TaxRateDetailsComponent,
          ),
      },
      {
        path: 'tax-rates',
        loadComponent: () =>
          import('./features/tax-rates/tax-rate-management/tax-rate-management.component').then(
            (m) => m.TaxRateManagementComponent,
          ),
      },
      {
        path: 'fiscal-years/new',
        loadComponent: () =>
          import('./features/fiscal-years/add-edit-fiscal-year/add-edit-fiscal-year.component').then(
            (m) => m.AddEditFiscalYearComponent,
          ),
      },
      {
        path: 'fiscal-years/:publicId/edit',
        loadComponent: () =>
          import('./features/fiscal-years/add-edit-fiscal-year/add-edit-fiscal-year.component').then(
            (m) => m.AddEditFiscalYearComponent,
          ),
      },
      {
        path: 'fiscal-years/:publicId',
        loadComponent: () =>
          import('./features/fiscal-years/fiscal-year-details/fiscal-year-details.component').then(
            (m) => m.FiscalYearDetailsComponent,
          ),
      },
      {
        path: 'fiscal-years',
        loadComponent: () =>
          import('./features/fiscal-years/fiscal-year-management/fiscal-year-management.component').then(
            (m) => m.FiscalYearManagementComponent,
          ),
      },
      {
        path: 'cost-centers/new',
        loadComponent: () =>
          import('./features/cost-centers/add-edit-cost-center/add-edit-cost-center.component').then(
            (m) => m.AddEditCostCenterComponent,
          ),
      },
      {
        path: 'cost-centers/:publicId/edit',
        loadComponent: () =>
          import('./features/cost-centers/add-edit-cost-center/add-edit-cost-center.component').then(
            (m) => m.AddEditCostCenterComponent,
          ),
      },
      {
        path: 'cost-centers',
        loadComponent: () =>
          import('./features/cost-centers/cost-center-management/cost-center-management.component').then(
            (m) => m.CostCenterManagementComponent,
          ),
      },
      {
        path: 'fixed-assets/categories/new',
        loadComponent: () =>
          import('./features/fixed-assets/add-edit-asset-category/add-edit-asset-category.component').then(
            (m) => m.AddEditAssetCategoryComponent,
          ),
      },
      {
        path: 'fixed-assets/categories/:publicId/edit',
        loadComponent: () =>
          import('./features/fixed-assets/add-edit-asset-category/add-edit-asset-category.component').then(
            (m) => m.AddEditAssetCategoryComponent,
          ),
      },
      {
        path: 'fixed-assets/categories',
        loadComponent: () =>
          import('./features/fixed-assets/asset-category-management/asset-category-management.component').then(
            (m) => m.AssetCategoryManagementComponent,
          ),
      },
      {
        path: 'fixed-assets/register/new',
        loadComponent: () =>
          import('./features/fixed-assets/add-edit-fixed-asset/add-edit-fixed-asset.component').then(
            (m) => m.AddEditFixedAssetComponent,
          ),
      },
      {
        path: 'fixed-assets/register/:publicId/edit',
        loadComponent: () =>
          import('./features/fixed-assets/add-edit-fixed-asset/add-edit-fixed-asset.component').then(
            (m) => m.AddEditFixedAssetComponent,
          ),
      },
      {
        path: 'fixed-assets/register/:publicId/transfer',
        loadComponent: () =>
          import('./features/fixed-assets/transfer-asset/transfer-asset.component').then(
            (m) => m.TransferAssetComponent,
          ),
      },
      {
        path: 'fixed-assets/register/:publicId/dispose',
        loadComponent: () =>
          import('./features/fixed-assets/dispose-asset/dispose-asset.component').then(
            (m) => m.DisposeAssetComponent,
          ),
      },
      {
        path: 'fixed-assets/register/:publicId',
        loadComponent: () =>
          import('./features/fixed-assets/fixed-asset-detail/fixed-asset-detail.component').then(
            (m) => m.FixedAssetDetailComponent,
          ),
      },
      {
        path: 'fixed-assets/register',
        loadComponent: () =>
          import('./features/fixed-assets/fixed-asset-management/fixed-asset-management.component').then(
            (m) => m.FixedAssetManagementComponent,
          ),
      },
      {
        path: 'fixed-assets/depreciation',
        loadComponent: () =>
          import('./features/fixed-assets/depreciation-run/depreciation-run.component').then(
            (m) => m.DepreciationRunComponent,
          ),
      },
      {
        path: 'fixed-assets/reports/asset-register',
        loadComponent: () =>
          import('./features/fixed-assets/asset-register-report/asset-register-report.component').then(
            (m) => m.AssetRegisterReportComponent,
          ),
      },
      {
        path: 'fixed-assets',
        loadComponent: () =>
          import('./features/fixed-assets/fixed-assets-dashboard/fixed-assets-dashboard.component').then(
            (m) => m.FixedAssetsDashboardComponent,
          ),
      },
      {
        path: 'journal-entries/new',
        loadComponent: () =>
          import('./features/journal-entries/add-edit-journal-entry/add-edit-journal-entry.component').then(
            (m) => m.AddEditJournalEntryComponent,
          ),
      },
      {
        path: 'journal-entries/:publicId/edit',
        loadComponent: () =>
          import('./features/journal-entries/add-edit-journal-entry/add-edit-journal-entry.component').then(
            (m) => m.AddEditJournalEntryComponent,
          ),
      },
      {
        path: 'journal-entries/:publicId',
        loadComponent: () =>
          import('./features/journal-entries/journal-entry-details/journal-entry-details.component').then(
            (m) => m.JournalEntryDetailsComponent,
          ),
      },
      {
        path: 'journal-entries',
        loadComponent: () =>
          import('./features/journal-entries/journal-entry-management/journal-entry-management.component').then(
            (m) => m.JournalEntryManagementComponent,
          ),
      },
      {
        path: 'accounting-reports',
        loadChildren: () =>
          import('./features/accounting-reports/accounting-reports.routes').then(
            (m) => m.ACCOUNTING_REPORTS_ROUTES,
          ),
      },
      {
        path: 'reports',
        loadChildren: () =>
          import('./features/reports/reports.routes').then((m) => m.REPORTS_ROUTES),
      },
      {
        path: 'accounting-settings',
        loadComponent: () =>
          import('./features/accounting-settings/accounting-settings.component').then(
            (m) => m.AccountingSettingsComponent,
          ),
      },
      {
        path: 'document-accounting-mappings/new',
        loadComponent: () =>
          import(
            './features/document-accounting-mappings/add-edit-document-accounting-mapping/add-edit-document-accounting-mapping.component'
          ).then((m) => m.AddEditDocumentAccountingMappingComponent),
      },
      {
        path: 'document-accounting-mappings/:publicId/edit',
        loadComponent: () =>
          import(
            './features/document-accounting-mappings/add-edit-document-accounting-mapping/add-edit-document-accounting-mapping.component'
          ).then((m) => m.AddEditDocumentAccountingMappingComponent),
      },
      {
        path: 'document-accounting-mappings',
        loadComponent: () =>
          import(
            './features/document-accounting-mappings/document-accounting-mapping-management/document-accounting-mapping-management.component'
          ).then((m) => m.DocumentAccountingMappingManagementComponent),
      },
      {
        path: 'chart-of-accounts',
        loadChildren: () =>
          import('./features/accounts/accounts.routes').then((m) => m.ACCOUNTS_ROUTES),
      },
      {
        path: 'accounts',
        pathMatch: 'full',
        redirectTo: 'chart-of-accounts',
      },
      {
        path: 'user-management/new',
        loadComponent: () =>
          import('./features/identity/add-edit-user/add-edit-user.component').then((m) => m.AddEditUserComponent),
      },
      {
        path: 'user-management/:publicId/edit',
        loadComponent: () =>
          import('./features/identity/add-edit-user/add-edit-user.component').then((m) => m.AddEditUserComponent),
      },
      {
        path: 'user-management/:publicId',
        loadComponent: () =>
          import('./features/identity/user-details/user-details.component').then((m) => m.UserDetailsComponent),
      },
      {
        path: 'user-management',
        loadComponent: () =>
          import('./features/identity/user-management/user-management.component').then(
            (m) => m.UserManagementComponent,
          ),
      },
      {
        path: 'role-management/new',
        loadComponent: () =>
          import('./features/identity/add-edit-role/add-edit-role.component').then((m) => m.AddEditRoleComponent),
      },
      {
        path: 'role-management/:publicId/permissions',
        loadComponent: () =>
          import('./features/identity/role-permissions/role-permissions.component').then(
            (m) => m.RolePermissionsComponent,
          ),
      },
      {
        path: 'role-management/:publicId/edit',
        loadComponent: () =>
          import('./features/identity/add-edit-role/add-edit-role.component').then((m) => m.AddEditRoleComponent),
      },
      {
        path: 'role-management/:publicId',
        loadComponent: () =>
          import('./features/identity/role-details/role-details.component').then((m) => m.RoleDetailsComponent),
      },
      {
        path: 'role-management',
        loadComponent: () =>
          import('./features/identity/role-management/role-management.component').then(
            (m) => m.RoleManagementComponent,
          ),
      },
      {
        path: 'inventory-items',
        redirectTo: 'products/products',
        pathMatch: 'full',
      },
      {
        path: 'products/products/new',
        loadComponent: () =>
          import('./features/products/add-edit-product/add-edit-product.component').then(
            (m) => m.AddEditProductComponent,
          ),
      },
      {
        path: 'products/products/:publicId/edit',
        loadComponent: () =>
          import('./features/products/add-edit-product/add-edit-product.component').then(
            (m) => m.AddEditProductComponent,
          ),
      },
      {
        path: 'products/products',
        loadComponent: () =>
          import('./features/products/product-management/product-management.component').then(
            (m) => m.ProductManagementComponent,
          ),
      },
      {
        path: 'products/units/new',
        loadComponent: () =>
          import('./features/units/add-edit-unit/add-edit-unit.component').then((m) => m.AddEditUnitComponent),
      },
      {
        path: 'products/units/:publicId/edit',
        loadComponent: () =>
          import('./features/units/add-edit-unit/add-edit-unit.component').then((m) => m.AddEditUnitComponent),
      },
      {
        path: 'products/units',
        loadComponent: () =>
          import('./features/units/unit-management/unit-management.component').then((m) => m.UnitManagementComponent),
      },
      {
        path: 'products/brands/new',
        loadComponent: () =>
          import('./features/brands/add-edit-brand/add-edit-brand.component').then((m) => m.AddEditBrandComponent),
      },
      {
        path: 'products/brands/:publicId/edit',
        loadComponent: () =>
          import('./features/brands/add-edit-brand/add-edit-brand.component').then((m) => m.AddEditBrandComponent),
      },
      {
        path: 'products/brands',
        loadComponent: () =>
          import('./features/brands/brand-management/brand-management.component').then(
            (m) => m.BrandManagementComponent,
          ),
      },
      {
        path: 'products/categories/new',
        loadComponent: () =>
          import('./features/categories/add-edit-category/add-edit-category.component').then(
            (m) => m.AddEditCategoryComponent,
          ),
      },
      {
        path: 'products/categories/:publicId/edit',
        loadComponent: () =>
          import('./features/categories/add-edit-category/add-edit-category.component').then(
            (m) => m.AddEditCategoryComponent,
          ),
      },
      {
        path: 'products/categories',
        loadComponent: () =>
          import('./features/categories/category-management/category-management.component').then(
            (m) => m.CategoryManagementComponent,
          ),
      },
      {
        path: 'products/price-lists/new',
        loadComponent: () =>
          import('./features/price-lists/add-edit-price-list/add-edit-price-list.component').then(
            (m) => m.AddEditPriceListComponent,
          ),
      },
      {
        path: 'products/price-lists/:publicId/edit',
        loadComponent: () =>
          import('./features/price-lists/add-edit-price-list/add-edit-price-list.component').then(
            (m) => m.AddEditPriceListComponent,
          ),
      },
      {
        path: 'products/price-lists',
        loadComponent: () =>
          import('./features/price-lists/price-list-management/price-list-management.component').then(
            (m) => m.PriceListManagementComponent,
          ),
      },
      {
        path: 'sequences/new',
        loadComponent: () =>
          import('./features/sequences/add-edit-sequence/add-edit-sequence.component').then(
            (m) => m.AddEditSequenceComponent,
          ),
      },
      {
        path: 'sequences/:publicId/edit',
        loadComponent: () =>
          import('./features/sequences/add-edit-sequence/add-edit-sequence.component').then(
            (m) => m.AddEditSequenceComponent,
          ),
      },
      {
        path: 'sequences/:publicId',
        loadComponent: () =>
          import('./features/sequences/sequence-details/sequence-details.component').then(
            (m) => m.SequenceDetailsComponent,
          ),
      },
      {
        path: 'sequences',
        loadComponent: () =>
          import('./features/sequences/sequence-management/sequence-management.component').then(
            (m) => m.SequenceManagementComponent,
          ),
      },
      {
        path: 'inventory-warehouses/new',
        loadComponent: () =>
          import('./features/warehouses/add-edit-warehouse/add-edit-warehouse.component').then(
            (m) => m.AddEditWarehouseComponent,
          ),
      },
      {
        path: 'inventory-warehouses/:publicId/edit',
        loadComponent: () =>
          import('./features/warehouses/add-edit-warehouse/add-edit-warehouse.component').then(
            (m) => m.AddEditWarehouseComponent,
          ),
      },
      {
        path: 'inventory-warehouses/:publicId',
        loadComponent: () =>
          import('./features/warehouses/warehouse-details/warehouse-details.component').then(
            (m) => m.WarehouseDetailsComponent,
          ),
      },
      {
        path: 'inventory/balances',
        loadComponent: () =>
          import(
            './features/inventory/inventory-balance-management/inventory-balance-management.component'
          ).then((m) => m.InventoryBalanceManagementComponent),
      },
      {
        path: 'inventory/mrp-shortages',
        loadComponent: () =>
          import('./features/inventory/mrp-shortage-dashboard/mrp-shortage-dashboard.component').then(
            (m) => m.MrpShortageDashboardComponent,
          ),
      },
      {
        path: 'inventory/movements',
        loadComponent: () =>
          import(
            './features/inventory/inventory-movement-management/inventory-movement-management.component'
          ).then((m) => m.InventoryMovementManagementComponent),
      },
      {
        path: 'inventory/item-ledger',
        loadComponent: () =>
          import('./features/inventory/inventory-item-ledger/inventory-item-ledger.component').then(
            (m) => m.InventoryItemLedgerComponent,
          ),
      },
      {
        path: 'inventory/batches/new',
        loadComponent: () =>
          import('./features/inventory/add-edit-inventory-batch/add-edit-inventory-batch.component').then(
            (m) => m.AddEditInventoryBatchComponent,
          ),
      },
      {
        path: 'inventory/batches/:publicId/edit',
        loadComponent: () =>
          import('./features/inventory/add-edit-inventory-batch/add-edit-inventory-batch.component').then(
            (m) => m.AddEditInventoryBatchComponent,
          ),
      },
      {
        path: 'inventory/batches',
        loadComponent: () =>
          import('./features/inventory/inventory-batch-management/inventory-batch-management.component').then(
            (m) => m.InventoryBatchManagementComponent,
          ),
      },
      {
        path: 'inventory/opening-balances',
        loadComponent: () =>
          import('./features/inventory/inventory-opening-balance/inventory-opening-balance.component').then(
            (m) => m.InventoryOpeningBalanceComponent,
          ),
      },
      {
        path: 'inventory/write-offs',
        loadComponent: () =>
          import(
            './features/inventory/inventory-write-offs/inventory-write-off-management.component'
          ).then((m) => m.InventoryWriteOffManagementComponent),
      },
      {
        path: 'inventory/transfer-lines',
        loadComponent: () =>
          import(
            './features/inventory/inventory-transfer-lines/inventory-transfer-lines-management/inventory-transfer-lines-management.component'
          ).then((m) => m.InventoryTransferLinesManagementComponent),
      },
      {
        path: 'inventory/pending-transfer-receipt',
        loadComponent: () =>
          import(
            './features/inventory/pending-transfer-receipt-report/pending-transfer-receipt-report.component'
          ).then((m) => m.PendingTransferReceiptReportComponent),
      },
      {
        path: 'inventory/transfers/new',
        loadComponent: () =>
          import(
            './features/inventory/inventory-transfers/add-edit-inventory-transfer/add-edit-inventory-transfer.component'
          ).then((m) => m.AddEditInventoryTransferComponent),
      },
      {
        path: 'inventory/transfers/:publicId/edit',
        loadComponent: () =>
          import(
            './features/inventory/inventory-transfers/add-edit-inventory-transfer/add-edit-inventory-transfer.component'
          ).then((m) => m.AddEditInventoryTransferComponent),
      },
      {
        path: 'inventory/transfers/:publicId/receive',
        loadComponent: () =>
          import(
            './features/inventory/inventory-transfers/inventory-transfer-receive/inventory-transfer-receive.component'
          ).then((m) => m.InventoryTransferReceiveComponent),
      },
      {
        path: 'inventory/transfers/:publicId',
        loadComponent: () =>
          import(
            './features/inventory/inventory-transfers/inventory-transfer-detail/inventory-transfer-detail.component'
          ).then((m) => m.InventoryTransferDetailComponent),
      },
      {
        path: 'inventory/transfers',
        loadComponent: () =>
          import(
            './features/inventory/inventory-transfers/inventory-transfer-management/inventory-transfer-management.component'
          ).then((m) => m.InventoryTransferManagementComponent),
      },
      {
        path: 'inventory/stock-requests/new',
        loadComponent: () =>
          import('./features/inventory/stock-requests/stock-request-create.component').then(
            (m) => m.StockRequestCreateComponent,
          ),
      },
      {
        path: 'inventory/stock-requests/:publicId',
        loadComponent: () =>
          import('./features/inventory/stock-requests/stock-request-detail/stock-request-detail.component').then(
            (m) => m.StockRequestDetailComponent,
          ),
      },
      {
        path: 'inventory/stock-requests',
        loadComponent: () =>
          import(
            './features/inventory/stock-requests/stock-request-management/stock-request-management.component'
          ).then((m) => m.StockRequestManagementComponent),
      },
      {
        path: 'inventory/discrepancies',
        loadComponent: () =>
          import(
            './features/inventory/discrepancies/inventory-discrepancy-management.component'
          ).then((m) => m.InventoryDiscrepancyManagementComponent),
      },
      {
        path: 'inventory/discrepancies/:publicId',
        loadComponent: () =>
          import(
            './features/inventory/discrepancies/inventory-discrepancy-detail.component'
          ).then((m) => m.InventoryDiscrepancyDetailComponent),
      },
      {
        path: 'audit-log',
        loadComponent: () =>
          import('./features/audit-log/audit-log.component').then((m) => m.AuditLogComponent),
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./features/notifications/notifications-center.component').then(
            (m) => m.NotificationsCenterComponent,
          ),
      },
      {
        path: 'messages',
        loadComponent: () =>
          import('./features/chat/messages-center.component').then((m) => m.MessagesCenterComponent),
      },
      {
        path: 'inventory/count-sessions/new',
        loadComponent: () =>
          import(
            './features/inventory/inventory-count-sessions/create-inventory-count-session/create-inventory-count-session.component'
          ).then((m) => m.CreateInventoryCountSessionComponent),
      },
      {
        path: 'inventory/count-sessions/:publicId',
        loadComponent: () =>
          import(
            './features/inventory/inventory-count-sessions/inventory-count-session-execute/inventory-count-session-execute.component'
          ).then((m) => m.InventoryCountSessionExecuteComponent),
      },
      {
        path: 'inventory/count-sessions',
        loadComponent: () =>
          import(
            './features/inventory/inventory-count-sessions/inventory-count-session-management/inventory-count-session-management.component'
          ).then((m) => m.InventoryCountSessionManagementComponent),
      },
      {
        path: 'inventory/serial-numbers',
        loadComponent: () =>
          import(
            './features/inventory/inventory-serial-management/inventory-serial-management.component'
          ).then((m) => m.InventorySerialManagementComponent),
      },
      {
        path: 'inventory/maintenance-history',
        loadComponent: () =>
          import(
            './features/inventory/maintenance-inventory-history/maintenance-inventory-history.component'
          ).then((m) => m.MaintenanceInventoryHistoryComponent),
      },
      {
        path: 'inventory/maintenance-in-service-products',
        loadComponent: () =>
          import(
            './features/inventory/maintenance-in-service-by-product/maintenance-in-service-by-product.component'
          ).then((m) => m.MaintenanceInServiceByProductComponent),
      },
      {
        path: 'inventory/maintenance-in-service-serials',
        loadComponent: () =>
          import(
            './features/inventory/maintenance-in-service-by-serial/maintenance-in-service-by-serial.component'
          ).then((m) => m.MaintenanceInServiceBySerialComponent),
      },
      {
        path: 'inventory/serial-trace',
        loadComponent: () =>
          import('./features/inventory/inventory-serial-trace/inventory-serial-trace.component').then(
            (m) => m.InventorySerialTraceComponent,
          ),
      },
      {
        path: 'inventory-warehouses',
        loadComponent: () =>
          import('./features/warehouses/warehouse-management/warehouse-management.component').then(
            (m) => m.WarehouseManagementComponent,
          ),
      },
      {
        path: 'treasury/safes/new',
        loadComponent: () =>
          import('./features/treasury/add-edit-safe/add-edit-safe.component').then((m) => m.AddEditSafeComponent),
      },
      {
        path: 'treasury/safes/:publicId/edit',
        loadComponent: () =>
          import('./features/treasury/add-edit-safe/add-edit-safe.component').then((m) => m.AddEditSafeComponent),
      },
      {
        path: 'treasury/safes',
        loadComponent: () =>
          import('./features/treasury/safe-management/safe-management.component').then(
            (m) => m.SafeManagementComponent,
          ),
      },
      {
        path: 'treasury/bank-accounts',
        loadComponent: () =>
          import('./features/treasury/bank-management/bank-management.component').then(
            (m) => m.BankManagementComponent,
          ),
      },
      {
        path: 'treasury/expense-categories/new',
        loadComponent: () =>
          import('./features/treasury/add-edit-expense-category/add-edit-expense-category.component').then(
            (m) => m.AddEditExpenseCategoryComponent,
          ),
      },
      {
        path: 'treasury/expense-categories/:publicId/edit',
        loadComponent: () =>
          import('./features/treasury/add-edit-expense-category/add-edit-expense-category.component').then(
            (m) => m.AddEditExpenseCategoryComponent,
          ),
      },
      {
        path: 'treasury/expense-categories',
        loadComponent: () =>
          import('./features/treasury/expense-category-management/expense-category-management.component').then(
            (m) => m.ExpenseCategoryManagementComponent,
          ),
      },
      {
        path: 'treasury/transactions/new',
        loadComponent: () =>
          import('./features/treasury/add-edit-transaction/add-edit-transaction.component').then(
            (m) => m.AddEditTransactionComponent,
          ),
      },
      {
        path: 'treasury/transactions/:publicId/post',
        loadComponent: () =>
          import('./features/treasury/transaction-post/transaction-post.component').then(
            (m) => m.TransactionPostComponent,
          ),
      },
      {
        path: 'treasury/transactions/:publicId/edit',
        loadComponent: () =>
          import('./features/treasury/add-edit-transaction/add-edit-transaction.component').then(
            (m) => m.AddEditTransactionComponent,
          ),
      },
      {
        path: 'treasury/transactions',
        loadComponent: () =>
          import('./features/treasury/transaction-management/transaction-management.component').then(
            (m) => m.TransactionManagementComponent,
          ),
      },
      {
        path: 'treasury/invoice-payments/sales/:invoicePublicId',
        loadComponent: () =>
          import('./features/treasury/record-invoice-payment/record-invoice-payment.component').then(
            (m) => m.RecordInvoicePaymentComponent,
          ),
      },
      {
        path: 'treasury/invoice-payments/purchases/:invoicePublicId',
        loadComponent: () =>
          import('./features/treasury/record-invoice-payment/record-invoice-payment.component').then(
            (m) => m.RecordInvoicePaymentComponent,
          ),
      },
      {
        path: 'treasury/invoice-payments',
        loadComponent: () =>
          import('./features/treasury/invoice-payment-management/invoice-payment-management.component').then(
            (m) => m.InvoicePaymentManagementComponent,
          ),
      },
      {
        path: 'treasury/expenses/new',
        loadComponent: () =>
          import('./features/treasury/add-edit-expense/add-edit-expense.component').then(
            (m) => m.AddEditExpenseComponent,
          ),
      },
      {
        path: 'treasury/expenses/:publicId/post',
        loadComponent: () =>
          import('./features/treasury/add-edit-expense/add-edit-expense.component').then(
            (m) => m.AddEditExpenseComponent,
          ),
      },
      {
        path: 'treasury/expenses/:publicId/edit',
        loadComponent: () =>
          import('./features/treasury/add-edit-expense/add-edit-expense.component').then(
            (m) => m.AddEditExpenseComponent,
          ),
      },
      {
        path: 'treasury/expenses',
        loadComponent: () =>
          import('./features/treasury/expense-management/expense-management.component').then(
            (m) => m.ExpenseManagementComponent,
          ),
      },
      {
        path: 'treasury/cheques/receivable',
        loadComponent: () =>
          import('./features/treasury/cheque-receivable-management/cheque-receivable-management.component').then(
            (m) => m.ChequeReceivableManagementComponent,
          ),
      },
      {
        path: 'treasury/cheques/payable',
        loadComponent: () =>
          import('./features/treasury/cheque-payable-management/cheque-payable-management.component').then(
            (m) => m.ChequePayableManagementComponent,
          ),
      },
      {
        path: 'treasury/electronic-wallets',
        loadComponent: () =>
          import('./features/treasury/electronic-wallet-management/electronic-wallet-management.component').then(
            (m) => m.ElectronicWalletManagementComponent,
          ),
      },
      {
        path: 'treasury/reconciliation',
        loadComponent: () =>
          import('./features/treasury/treasury-reconciliation/treasury-reconciliation.component').then(
            (m) => m.TreasuryReconciliationComponent,
          ),
      },
      {
        path: 'hr/job-titles/new',
        loadComponent: () =>
          import('./features/hr/add-edit-job-title/add-edit-job-title.component').then(
            (m) => m.AddEditJobTitleComponent,
          ),
      },
      {
        path: 'hr/job-titles/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/add-edit-job-title/add-edit-job-title.component').then(
            (m) => m.AddEditJobTitleComponent,
          ),
      },
      {
        path: 'hr/job-titles',
        loadComponent: () =>
          import('./features/hr/job-title-management/job-title-management.component').then(
            (m) => m.JobTitleManagementComponent,
          ),
      },
      {
        path: 'projects/new',
        loadComponent: () =>
          import('./features/projects/add-edit-project/add-edit-project.component').then(
            (m) => m.AddEditProjectComponent,
          ),
      },
      {
        path: 'projects/:publicId/edit',
        loadComponent: () =>
          import('./features/projects/add-edit-project/add-edit-project.component').then(
            (m) => m.AddEditProjectComponent,
          ),
      },
      {
        path: 'projects',
        loadChildren: () =>
          import('./features/projects/project-workspace.routes').then((m) => m.PROJECT_WORKSPACE_ROUTES),
      },
      {
        path: 'hr/departments/new',
        loadComponent: () =>
          import('./features/hr/add-edit-department/add-edit-department.component').then(
            (m) => m.AddEditDepartmentComponent,
          ),
      },
      {
        path: 'hr/departments/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/add-edit-department/add-edit-department.component').then(
            (m) => m.AddEditDepartmentComponent,
          ),
      },
      {
        path: 'hr/departments',
        loadComponent: () =>
          import('./features/hr/department-management/department-management.component').then(
            (m) => m.DepartmentManagementComponent,
          ),
      },
      {
        path: 'hr/employees/new',
        loadComponent: () =>
          import('./features/hr/add-edit-employee/add-edit-employee.component').then(
            (m) => m.AddEditEmployeeComponent,
          ),
      },
      {
        path: 'hr/employees/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/add-edit-employee/add-edit-employee.component').then(
            (m) => m.AddEditEmployeeComponent,
          ),
      },
      {
        path: 'hr/employees/:publicId',
        loadComponent: () =>
          import('./features/hr/employee-details/employee-details.component').then(
            (m) => m.EmployeeDetailsComponent,
          ),
      },
      {
        path: 'hr/employees',
        loadComponent: () =>
          import('./features/hr/employee-management/employee-management.component').then(
            (m) => m.EmployeeManagementComponent,
          ),
      },
      {
        path: 'hr/attendance/new',
        loadComponent: () =>
          import('./features/hr/add-edit-attendance/add-edit-attendance.component').then(
            (m) => m.AddEditAttendanceComponent,
          ),
      },
      {
        path: 'hr/attendance/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/add-edit-attendance/add-edit-attendance.component').then(
            (m) => m.AddEditAttendanceComponent,
          ),
      },
      {
        path: 'hr/attendance-reports',
        loadComponent: () =>
          import('./features/hr/attendance-reports/attendance-reports.component').then(
            (m) => m.AttendanceReportsComponent,
          ),
      },
      {
        path: 'hr/attendance-devices',
        loadComponent: () =>
          import('./features/hr/attendance-devices/attendance-devices.component').then(
            (m) => m.AttendanceDevicesComponent,
          ),
      },
      {
        path: 'data-import/:entityType/:batchId',
        loadComponent: () =>
          import('./features/data-import/data-import-review/data-import-review.component').then(
            (m) => m.DataImportReviewComponent,
          ),
      },
      {
        path: 'data-import/:entityType',
        loadComponent: () =>
          import('./features/data-import/data-import-wizard/data-import-wizard.component').then(
            (m) => m.DataImportWizardComponent,
          ),
      },
      {
        path: 'hr/attendance-imports/import',
        loadComponent: () =>
          import('./features/hr/attendance-import-wizard/attendance-import-wizard.component').then(
            (m) => m.AttendanceImportWizardComponent,
          ),
      },
      {
        path: 'hr/attendance-imports/:publicId',
        loadComponent: () =>
          import('./features/hr/attendance-import-review/attendance-import-review.component').then(
            (m) => m.AttendanceImportReviewComponent,
          ),
      },
      {
        path: 'hr/attendance-imports',
        loadComponent: () =>
          import('./features/hr/attendance-import-management/attendance-import-management.component').then(
            (m) => m.AttendanceImportManagementComponent,
          ),
      },
      {
        path: 'hr/attendance',
        loadComponent: () =>
          import('./features/hr/attendance-management/attendance-management.component').then(
            (m) => m.AttendanceManagementComponent,
          ),
      },
      {
        path: 'hr/leave-requests/new',
        loadComponent: () =>
          import('./features/hr/add-edit-leave-request/add-edit-leave-request.component').then(
            (m) => m.AddEditLeaveRequestComponent,
          ),
      },
      {
        path: 'hr/leave-requests/:publicId',
        loadComponent: () =>
          import('./features/hr/leave-request-details/leave-request-details.component').then(
            (m) => m.LeaveRequestDetailsComponent,
          ),
      },
      {
        path: 'hr/leave-requests',
        loadComponent: () =>
          import('./features/hr/leave-request-management/leave-request-management.component').then(
            (m) => m.LeaveRequestManagementComponent,
          ),
      },
      {
        path: 'hr/leave-types/new',
        loadComponent: () =>
          import('./features/hr/add-edit-leave-type/add-edit-leave-type.component').then(
            (m) => m.AddEditLeaveTypeComponent,
          ),
      },
      {
        path: 'hr/leave-types/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/add-edit-leave-type/add-edit-leave-type.component').then(
            (m) => m.AddEditLeaveTypeComponent,
          ),
      },
      {
        path: 'hr/leave-types',
        loadComponent: () =>
          import('./features/hr/leave-type-management/leave-type-management.component').then(
            (m) => m.LeaveTypeManagementComponent,
          ),
      },
      {
        path: 'hr/dashboard',
        loadComponent: () =>
          import('./features/hr/hr-dashboard/hr-dashboard.component').then((m) => m.HrDashboardComponent),
      },
      {
        path: 'hr/reports',
        loadChildren: () =>
          import('./features/hr-reports/hr-reports.routes').then((m) => m.HR_REPORTS_ROUTES),
      },
      {
        path: 'hr/payroll',
        loadChildren: () => import('./features/hr/payroll.routes').then((m) => m.HR_PAYROLL_ROUTES),
      },
      {
        path: 'hr/requests/new',
        loadComponent: () =>
          import('./features/hr/add-edit-hr-request/add-edit-hr-request.component').then(
            (m) => m.AddEditHrRequestComponent,
          ),
      },
      {
        path: 'hr/requests/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/add-edit-hr-request/add-edit-hr-request.component').then(
            (m) => m.AddEditHrRequestComponent,
          ),
      },
      {
        path: 'hr/requests/:publicId',
        loadComponent: () =>
          import('./features/hr/hr-request-details/hr-request-details.component').then(
            (m) => m.HrRequestDetailsComponent,
          ),
      },
      {
        path: 'hr/requests',
        loadComponent: () =>
          import('./features/hr/hr-request-management/hr-request-management.component').then(
            (m) => m.HrRequestManagementComponent,
          ),
      },
      {
        path: 'hr/approvals',
        loadComponent: () =>
          import('./features/hr/hr-approvals/hr-approvals.component').then((m) => m.HrApprovalsComponent),
      },
      {
        path: 'hr/public-holidays/new',
        loadComponent: () =>
          import('./features/hr/add-edit-public-holiday/add-edit-public-holiday.component').then(
            (m) => m.AddEditPublicHolidayComponent,
          ),
      },
      {
        path: 'hr/public-holidays/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/add-edit-public-holiday/add-edit-public-holiday.component').then(
            (m) => m.AddEditPublicHolidayComponent,
          ),
      },
      {
        path: 'hr/public-holidays/:publicId',
        loadComponent: () =>
          import('./features/hr/public-holiday-details/public-holiday-details.component').then(
            (m) => m.PublicHolidayDetailsComponent,
          ),
      },
      {
        path: 'hr/public-holidays',
        loadComponent: () =>
          import('./features/hr/public-holiday-management/public-holiday-management.component').then(
            (m) => m.PublicHolidayManagementComponent,
          ),
      },
      {
        path: 'hr/leave-balances/new',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'أرصدة الإجازات', titleEn: 'Leave balances', descriptionAr: 'إضافة رصيد إجازات لموظف ونوع إجازة وسنة.', descriptionEn: 'Add leave balance for an employee, leave type, and year.', icon: 'event_repeat', basePath: '/app/hr/leave-balances', mode: 'create' },
      },
      {
        path: 'hr/leave-balances/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'أرصدة الإجازات', titleEn: 'Leave balances', descriptionAr: 'تعديل رصيد الإجازات.', descriptionEn: 'Edit leave balance.', icon: 'event_repeat', basePath: '/app/hr/leave-balances', mode: 'edit' },
      },
      {
        path: 'hr/leave-balances/:publicId',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'أرصدة الإجازات', titleEn: 'Leave balances', descriptionAr: 'تفاصيل رصيد الإجازات وحركة الاستخدام والترحيل.', descriptionEn: 'Leave balance details, usage, and carry-over.', icon: 'event_repeat', basePath: '/app/hr/leave-balances', mode: 'details' },
      },
      {
        path: 'hr/leave-balances',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'أرصدة الإجازات', titleEn: 'Leave balances', descriptionAr: 'إدارة أرصدة الإجازات لكل موظف.', descriptionEn: 'Manage employee leave balances.', icon: 'event_repeat', basePath: '/app/hr/leave-balances' },
      },
      {
        path: 'hr/performance/new',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'تقييم الأداء', titleEn: 'Performance management', descriptionAr: 'إضافة دورة أو تقييم أداء.', descriptionEn: 'Create a performance cycle or review.', icon: 'monitoring', basePath: '/app/hr/performance', mode: 'create' },
      },
      {
        path: 'hr/performance/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'تقييم الأداء', titleEn: 'Performance management', descriptionAr: 'تعديل تقييم الأداء.', descriptionEn: 'Edit performance review.', icon: 'monitoring', basePath: '/app/hr/performance', mode: 'edit' },
      },
      {
        path: 'hr/performance/:publicId',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'تقييم الأداء', titleEn: 'Performance management', descriptionAr: 'تفاصيل التقييم والأهداف والنتيجة.', descriptionEn: 'Review details, goals, and score.', icon: 'monitoring', basePath: '/app/hr/performance', mode: 'details' },
      },
      {
        path: 'hr/performance',
        loadComponent: () =>
          import('./features/hr/hr-performance-management/hr-performance-management.component').then(
            (m) => m.HrPerformanceManagementComponent,
          ),
      },
      {
        path: 'hr/training/new',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'التدريب والتطوير', titleEn: 'Training & development', descriptionAr: 'إضافة خطة أو سجل تدريب.', descriptionEn: 'Create a training plan or record.', icon: 'school', basePath: '/app/hr/training', mode: 'create' },
      },
      {
        path: 'hr/training/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'التدريب والتطوير', titleEn: 'Training & development', descriptionAr: 'تعديل بيانات التدريب.', descriptionEn: 'Edit training data.', icon: 'school', basePath: '/app/hr/training', mode: 'edit' },
      },
      {
        path: 'hr/training/:publicId',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'التدريب والتطوير', titleEn: 'Training & development', descriptionAr: 'تفاصيل التدريب والشهادات والتكلفة.', descriptionEn: 'Training details, certificates, and cost.', icon: 'school', basePath: '/app/hr/training', mode: 'details' },
      },
      {
        path: 'hr/training',
        loadComponent: () =>
          import('./features/hr/hr-training-management/hr-training-management.component').then(
            (m) => m.HrTrainingManagementComponent,
          ),
      },
      {
        path: 'hr/disciplinary',
        redirectTo: 'hr/legal',
        pathMatch: 'full',
      },
      {
        path: 'hr/legal/violations/new',
        loadComponent: () =>
          import('./features/hr/legal-records/register-violation/register-violation.component').then(
            (m) => m.RegisterViolationComponent,
          ),
      },
      {
        path: 'hr/legal/violations/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/legal-records/register-violation/register-violation.component').then(
            (m) => m.RegisterViolationComponent,
          ),
      },
      {
        path: 'hr/legal/warnings/new',
        loadComponent: () =>
          import('./features/hr/legal-records/issue-warning/issue-warning.component').then((m) => m.IssueWarningComponent),
      },
      {
        path: 'hr/legal/warnings/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/legal-records/issue-warning/issue-warning.component').then((m) => m.IssueWarningComponent),
      },
      {
        path: 'hr/legal/penalties/new',
        loadComponent: () =>
          import('./features/hr/legal-records/penalty-decision/penalty-decision.component').then(
            (m) => m.PenaltyDecisionComponent,
          ),
      },
      {
        path: 'hr/legal/penalties/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/legal-records/penalty-decision/penalty-decision.component').then(
            (m) => m.PenaltyDecisionComponent,
          ),
      },
      {
        path: 'hr/legal/end-of-service/new',
        loadComponent: () =>
          import('./features/hr/legal-records/end-of-service-settlement/end-of-service-settlement.component').then(
            (m) => m.EndOfServiceSettlementComponent,
          ),
      },
      {
        path: 'hr/legal/end-of-service/:publicId',
        loadComponent: () =>
          import('./features/hr/legal-records/end-of-service-settlement/end-of-service-settlement.component').then(
            (m) => m.EndOfServiceSettlementComponent,
          ),
      },
      {
        path: 'hr/legal',
        loadComponent: () =>
          import('./features/hr/legal-records/legal-records-hub/legal-records-hub.component').then(
            (m) => m.LegalRecordsHubComponent,
          ),
      },
      {
        path: 'hr/org-chart/new',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'الهيكل التنظيمي', titleEn: 'Organization chart', descriptionAr: 'إضافة علاقة إدارية أو مسار تقارير.', descriptionEn: 'Create a reporting line or org relation.', icon: 'account_tree', basePath: '/app/hr/org-chart', mode: 'create' },
      },
      {
        path: 'hr/org-chart/:publicId/edit',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'الهيكل التنظيمي', titleEn: 'Organization chart', descriptionAr: 'تعديل علاقة إدارية.', descriptionEn: 'Edit reporting line.', icon: 'account_tree', basePath: '/app/hr/org-chart', mode: 'edit' },
      },
      {
        path: 'hr/org-chart/:publicId',
        loadComponent: () =>
          import('./features/hr/hr-module-page/hr-module-page.component').then((m) => m.HrModulePageComponent),
        data: { titleAr: 'الهيكل التنظيمي', titleEn: 'Organization chart', descriptionAr: 'تفاصيل العلاقة الإدارية.', descriptionEn: 'Reporting line details.', icon: 'account_tree', basePath: '/app/hr/org-chart', mode: 'details' },
      },
      {
        path: 'hr/org-chart',
        loadComponent: () =>
          import('./features/hr/hr-org-chart/hr-org-chart.component').then((m) => m.HrOrgChartComponent),
      },
      {
        path: 'hr/salaries',
        pathMatch: 'full',
        redirectTo: 'hr/payroll',
      },
      {
        path: 'hr/settings',
        loadComponent: () =>
          import('./features/hr/hr-settings-hub/hr-settings-hub.component').then((m) => m.HrSettingsHubComponent),
      },
      {
        path: 'hr',
        pathMatch: 'full',
        redirectTo: 'hr/departments',
      },
      {
        path: 'finance-invoices',
        loadComponent: () =>
          import('./features/finance-invoices/finance-invoices-hub/finance-invoices-hub.component').then(
            (m) => m.FinanceInvoicesHubComponent,
          ),
      },
      {
        path: 'finance-reports',
        redirectTo: 'reports',
        pathMatch: 'full',
      },
    ],
  },
  { path: '', pathMatch: 'full', redirectTo: 'app' },
  { path: '**', redirectTo: 'app' },
];
