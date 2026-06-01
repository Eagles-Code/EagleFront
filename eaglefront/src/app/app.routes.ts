import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { guestGuard } from './core/auth/guest.guard';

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
        loadComponent: () =>
          import('./features/shell/dashboard-home.component').then((m) => m.DashboardHomeComponent),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/shell/profile-page.component').then((m) => m.ProfilePageComponent),
      },
      {
        path: 'organization',
        loadComponent: () =>
          import('./features/organization/organization-profile.component').then(
            (m) => m.OrganizationProfileComponent,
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
        path: 'accounting-settings',
        loadComponent: () =>
          import('./features/accounting-settings/accounting-settings.component').then(
            (m) => m.AccountingSettingsComponent,
          ),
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
        path: 'finance-invoices',
        loadComponent: () =>
          import('./features/shell/shell-page-placeholder.component').then((m) => m.ShellPagePlaceholderComponent),
        data: { titleKey: 'shell.nav.items.financeInvoices' },
      },
      {
        path: 'finance-reports',
        loadComponent: () =>
          import('./features/shell/shell-page-placeholder.component').then((m) => m.ShellPagePlaceholderComponent),
        data: { titleKey: 'shell.nav.items.financeReports' },
      },
    ],
  },
  { path: '', pathMatch: 'full', redirectTo: 'app' },
  { path: '**', redirectTo: 'app' },
];
