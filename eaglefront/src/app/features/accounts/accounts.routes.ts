import { Routes } from '@angular/router';

/** Base path segment for chart-of-accounts feature (under `/app`). */
export const ACCOUNTS_ROUTE_BASE = 'chart-of-accounts';

export function accountsAppPath(suffix = ''): string {
  const base = `/app/${ACCOUNTS_ROUTE_BASE}`;
  return suffix ? `${base}/${suffix.replace(/^\//, '')}` : base;
}

const GUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isAccountPublicId(value: string | null | undefined): boolean {
  const id = value?.trim();
  return !!id && GUID_PATTERN.test(id);
}

export const ACCOUNTS_ROUTES: Routes = [
  {
    path: 'new',
    loadComponent: () =>
      import('./add-edit-account/add-edit-account.component').then((m) => m.AddEditAccountComponent),
  },
  {
    path: ':publicId/edit',
    loadComponent: () =>
      import('./add-edit-account/add-edit-account.component').then((m) => m.AddEditAccountComponent),
  },
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./account-management/account-management.component').then((m) => m.AccountManagementComponent),
  },
  {
    path: ':publicId',
    loadComponent: () =>
      import('./account-details/account-details.component').then((m) => m.AccountDetailsComponent),
  },
];
