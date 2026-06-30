import { Routes } from '@angular/router';

export const REPORTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./reports-hub/reports-hub.component').then((m) => m.ReportsHubComponent),
  },
  {
    path: ':category/:reportKey',
    loadComponent: () =>
      import('./report-page/report-page.component').then((m) => m.ReportPageComponent),
  },
];
