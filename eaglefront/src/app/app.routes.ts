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
        loadComponent: () =>
          import('./features/shell/shell-page-placeholder.component').then((m) => m.ShellPagePlaceholderComponent),
        data: { titleKey: 'shell.nav.items.inventoryItems' },
      },
      {
        path: 'inventory-warehouses',
        loadComponent: () =>
          import('./features/shell/shell-page-placeholder.component').then((m) => m.ShellPagePlaceholderComponent),
        data: { titleKey: 'shell.nav.items.inventoryWarehouses' },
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
