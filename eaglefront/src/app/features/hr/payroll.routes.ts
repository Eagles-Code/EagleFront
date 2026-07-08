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
        path: 'structure-types',
        loadComponent: () =>
          import('./payroll-setup-crud/payroll-setup-crud.component').then((m) => m.PayrollSetupCrudComponent),
        data: { payrollCrudKind: 'salary-structure-types' },
      },
      {
        path: 'structures',
        loadComponent: () =>
          import('./salary-structures/salary-structures.component').then((m) => m.SalaryStructuresComponent),
      },
      {
        path: 'rule-categories',
        loadComponent: () =>
          import('./payroll-setup-crud/payroll-setup-crud.component').then((m) => m.PayrollSetupCrudComponent),
        data: { payrollCrudKind: 'salary-rule-categories' },
      },
      {
        path: 'rules',
        loadComponent: () =>
          import('./salary-rules/salary-rules.component').then((m) => m.SalaryRulesComponent),
      },
      {
        path: 'rule-parameters',
        loadComponent: () =>
          import('./payroll-setup-crud/payroll-setup-crud.component').then((m) => m.PayrollSetupCrudComponent),
        data: { payrollCrudKind: 'salary-rule-parameters' },
      },
      {
        path: 'work-entry-types',
        loadComponent: () =>
          import('./payroll-setup-crud/payroll-setup-crud.component').then((m) => m.PayrollSetupCrudComponent),
        data: { payrollCrudKind: 'work-entry-types' },
      },
      {
        path: 'work-entries',
        loadComponent: () =>
          import('./work-entries/work-entries.component').then((m) => m.WorkEntriesComponent),
      },
      {
        path: 'other-input-types',
        loadComponent: () =>
          import('./payroll-setup-crud/payroll-setup-crud.component').then((m) => m.PayrollSetupCrudComponent),
        data: { payrollCrudKind: 'payroll-other-input-types' },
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
