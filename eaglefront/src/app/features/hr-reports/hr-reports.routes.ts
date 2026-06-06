import { Routes } from '@angular/router';

export const HR_REPORTS_ROUTE_BASE = 'hr/reports';

export function hrReportsAppPath(suffix = ''): string {
  const base = `/app/${HR_REPORTS_ROUTE_BASE}`;
  if (!suffix) {
    return base;
  }
  const path = suffix.startsWith('/') ? suffix.slice(1) : suffix;
  return `${base}/${path}`;
}

const reportRoute = (path: string, reportKey: string) => ({
  path,
  loadComponent: () =>
    import('./hr-report-page/hr-report-page.component').then((m) => m.HrReportPageComponent),
  data: { reportKey },
});

export const HR_REPORTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./hr-reports-hub/hr-reports-hub.component').then((m) => m.HrReportsHubComponent),
  },
  reportRoute('attendance-summary', 'attendance-summary'),
  reportRoute('attendance-by-employee', 'attendance-by-employee'),
  reportRoute('leave-summary', 'leave-summary'),
  reportRoute('leave-by-leave-type', 'leave-by-leave-type'),
  reportRoute('payroll-summary', 'payroll-summary'),
  reportRoute('payroll-by-item-type', 'payroll-by-item-type'),
  reportRoute('workforce-summary', 'workforce-summary'),
  reportRoute('salary-by-department', 'salary-by-department'),
  reportRoute('contract-expiry', 'contract-expiry'),
];
