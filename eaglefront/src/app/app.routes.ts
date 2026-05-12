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
