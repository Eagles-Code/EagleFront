import { Routes } from '@angular/router';

export const HR_PAYROLL_ROUTE_BASE = 'hr/payroll';

export function hrPayrollAppPath(suffix = ''): string {
  const base = `/app/${HR_PAYROLL_ROUTE_BASE}`;
  if (!suffix) {
    return base;
  }
  const path = suffix.startsWith('/') ? suffix.slice(1) : suffix;
  return `${base}/${path}`;
}

export const HR_PAYROLL_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./design/hr-payroll-shell/hr-payroll-shell.component').then((m) => m.HrPayrollShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'runs' },
      {
        path: 'runs',
        loadComponent: () =>
          import('./payroll-run-management/payroll-run-management.component').then(
            (m) => m.PayrollRunManagementComponent,
          ),
      },
      {
        path: 'runs/new',
        loadComponent: () =>
          import('./add-edit-payroll-run/add-edit-payroll-run.component').then((m) => m.AddEditPayrollRunComponent),
      },
      {
        path: 'runs/:publicId',
        loadComponent: () =>
          import('./payroll-run-details/payroll-run-details.component').then((m) => m.PayrollRunDetailsComponent),
      },
      {
        path: 'runs/:runId/payslip/:employeeId',
        loadComponent: () =>
          import('./payroll-payslip/payroll-payslip.component').then((m) => m.PayrollPayslipComponent),
      },
      {
        path: 'recurring',
        loadComponent: () =>
          import('./payroll-recurring-items/payroll-recurring-items.component').then(
            (m) => m.PayrollRecurringItemsComponent,
          ),
      },
      {
        path: 'reports',
        loadChildren: () =>
          import('../hr-reports/hr-reports.routes').then((m) => m.HR_REPORTS_ROUTES),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./hr-settings-hub/hr-settings-hub.component').then((m) => m.HrSettingsHubComponent),
        data: { payrollContext: true },
      },
    ],
  },
];
