import { Routes } from '@angular/router';

export const ACCOUNTING_REPORTS_ROUTE_BASE = 'accounting-reports';

export function accountingReportsAppPath(suffix = ''): string {
  const base = `/app/${ACCOUNTING_REPORTS_ROUTE_BASE}`;
  if (!suffix) {
    return base;
  }
  const path = suffix.startsWith('/') ? suffix.slice(1) : suffix;
  return `${base}/${path}`;
}

export const ACCOUNTING_REPORTS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./reports-hub/reports-hub.component').then((m) => m.ReportsHubComponent),
  },
  {
    path: 'trial-balance',
    loadComponent: () =>
      import('./trial-balance-report/trial-balance-report.component').then(
        (m) => m.TrialBalanceReportComponent,
      ),
  },
  {
    path: 'general-ledger',
    loadComponent: () =>
      import('./general-ledger-report/general-ledger-report.component').then(
        (m) => m.GeneralLedgerReportComponent,
      ),
  },
  {
    path: 'financial-statements',
    loadComponent: () =>
      import('./financial-statements-report/financial-statements-report.component').then(
        (m) => m.FinancialStatementsReportComponent,
      ),
  },
  {
    path: 'cash-flow',
    loadComponent: () =>
      import('./cash-flow-report/cash-flow-report.component').then((m) => m.CashFlowReportComponent),
  },
  {
    path: 'account-statements',
    loadComponent: () =>
      import('./account-statements-report/account-statements-report.component').then(
        (m) => m.AccountStatementsReportComponent,
      ),
  },
  {
    path: 'account-statements/:accountPublicId',
    loadComponent: () =>
      import('./account-statement-detail/account-statement-detail.component').then(
        (m) => m.AccountStatementDetailComponent,
      ),
  },
  {
    path: 'budget-summary',
    loadComponent: () =>
      import('./budget-summary-report/budget-summary-report.component').then(
        (m) => m.BudgetSummaryReportComponent,
      ),
  },
  {
    path: 'partner-ledger',
    loadComponent: () =>
      import('./partner-ledger-report/partner-ledger-report.component').then(
        (m) => m.PartnerLedgerReportComponent,
      ),
  },
];
