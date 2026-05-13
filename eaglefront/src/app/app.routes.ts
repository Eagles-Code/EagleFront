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
