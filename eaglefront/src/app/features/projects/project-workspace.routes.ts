import { Routes } from '@angular/router';

export const PROJECT_WORKSPACE_ROUTE_BASE = 'projects';

export function projectWorkspaceAppPath(publicId: string, suffix = ''): string {
  const base = `/app/${PROJECT_WORKSPACE_ROUTE_BASE}/${publicId}`;
  if (!suffix) {
    return base;
  }
  const path = suffix.startsWith('/') ? suffix.slice(1) : suffix;
  return `${base}/${path}`;
}

export const PROJECT_WORKSPACE_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./project-management/project-management.component').then(
        (m) => m.ProjectManagementComponent,
      ),
  },
  {
    path: 'wbs-gantt',
    loadComponent: () =>
      import('./project-workspace/tabs/project-wbs-tab/project-wbs-tab.component').then(
        (m) => m.ProjectWbsTabComponent,
      ),
  },
  {
    path: 'wbs-gantt/:publicId',
    loadComponent: () =>
      import('./project-workspace/tabs/project-wbs-tab/project-wbs-tab.component').then(
        (m) => m.ProjectWbsTabComponent,
      ),
  },
  {
    path: 'my-tasks',
    loadComponent: () =>
      import('./my-tasks-kanban/my-tasks-kanban.component').then((m) => m.MyTasksKanbanComponent),
  },
  {
    path: 'my-timesheet',
    loadComponent: () =>
      import('./my-timesheet-entry/my-timesheet-entry.component').then((m) => m.MyTimesheetEntryComponent),
  },
  {
    path: 'timesheet-approval',
    loadComponent: () =>
      import('./timesheet-approval/timesheet-approval.component').then((m) => m.TimesheetApprovalComponent),
  },
  {
    path: 'resource-capacity-planning',
    loadComponent: () =>
      import('./resource-capacity-planning/resource-capacity-planning.component').then(
        (m) => m.ResourceCapacityPlanningComponent,
      ),
  },
  {
    path: 'budget-setup',
    loadComponent: () =>
      import('./project-budget-setup/project-budget-setup.component').then(
        (m) => m.ProjectBudgetSetupComponent,
      ),
  },
  {
    path: 'budget-setup/:publicId',
    loadComponent: () =>
      import('./project-budget-setup/project-budget-setup.component').then(
        (m) => m.ProjectBudgetSetupComponent,
      ),
  },
  {
    path: 'budget-vs-actual-committed',
    loadComponent: () =>
      import('./budget-vs-actual-committed-report/budget-vs-actual-committed-report.component').then(
        (m) => m.BudgetVsActualCommittedReportComponent,
      ),
  },
  {
    path: 'budget-vs-actual-committed/:publicId',
    loadComponent: () =>
      import('./budget-vs-actual-committed-report/budget-vs-actual-committed-report.component').then(
        (m) => m.BudgetVsActualCommittedReportComponent,
      ),
  },
  {
    path: 'subcontract-agreements',
    loadComponent: () =>
      import('./project-scope-picker/project-scope-picker.component').then((m) => m.ProjectScopePickerComponent),
    data: {
      pickerTitleKey: 'projectWorkspace.subcontractsPageTitle',
      pickerSubtitleKey: 'projectWorkspace.subcontractsPageSubtitle',
      pickerBasePath: 'subcontract-agreements',
    },
  },
  {
    path: 'subcontract-agreements/:publicId',
    loadComponent: () =>
      import('./project-workspace/tabs/project-subcontracts-tab/project-subcontracts-tab.component').then(
        (m) => m.ProjectSubcontractsTabComponent,
      ),
  },
  {
    path: 'change-orders',
    loadComponent: () =>
      import('./project-scope-picker/project-scope-picker.component').then((m) => m.ProjectScopePickerComponent),
    data: {
      pickerTitleKey: 'projectWorkspace.changeOrdersTitle',
      pickerSubtitleKey: 'projectScopePicker.selectProjectHint',
      pickerBasePath: 'change-orders',
    },
  },
  {
    path: 'change-orders/:publicId',
    loadComponent: () =>
      import('./project-workspace/tabs/project-change-orders-tab/project-change-orders-tab.component').then(
        (m) => m.ProjectChangeOrdersTabComponent,
      ),
  },
  {
    path: 'subcontract-valuations',
    loadComponent: () =>
      import('./project-scope-picker/project-scope-picker.component').then((m) => m.ProjectScopePickerComponent),
    data: {
      pickerTitleKey: 'projectSubcontractValuations.pageTitle',
      pickerSubtitleKey: 'projectScopePicker.selectProjectHint',
      pickerBasePath: 'subcontract-valuations',
    },
  },
  {
    path: 'subcontract-valuations/:publicId',
    loadComponent: () =>
      import('./subcontract-valuations-page/subcontract-valuations-page.component').then(
        (m) => m.SubcontractValuationsPageComponent,
      ),
  },
  {
    path: 'progress-billing',
    loadComponent: () =>
      import('./project-scope-picker/project-scope-picker.component').then((m) => m.ProjectScopePickerComponent),
    data: {
      pickerTitleKey: 'projectProgressBilling.pageTitle',
      pickerSubtitleKey: 'projectScopePicker.selectProjectHint',
      pickerBasePath: 'progress-billing',
    },
  },
  {
    path: 'progress-billing/:publicId',
    loadComponent: () =>
      import('./project-workspace/tabs/project-billing-tab/project-billing-tab.component').then(
        (m) => m.ProjectBillingTabComponent,
      ),
  },
  {
    path: 'poc-schedule',
    loadComponent: () =>
      import('./poc-schedule-report/poc-schedule-report.component').then((m) => m.PocScheduleReportComponent),
  },
  {
    path: 'evm',
    loadComponent: () =>
      import('./project-scope-picker/project-scope-picker.component').then((m) => m.ProjectScopePickerComponent),
    data: {
      pickerTitleKey: 'projectEvm.pageTitle',
      pickerSubtitleKey: 'projectScopePicker.selectProjectHint',
      pickerBasePath: 'evm',
    },
  },
  {
    path: 'evm/:publicId',
    loadComponent: () => import('./evm-dashboard/evm-dashboard.component').then((m) => m.EvmDashboardComponent),
  },
  {
    path: 'contract-asset-liability',
    loadComponent: () =>
      import('./contract-asset-liability-report/contract-asset-liability-report.component').then(
        (m) => m.ContractAssetLiabilityReportComponent,
      ),
  },
  {
    path: 'project-settings',
    loadComponent: () =>
      import('./project-settings/project-settings.component').then((m) => m.ProjectSettingsComponent),
  },
  {
    path: ':publicId',
    loadComponent: () =>
      import('./project-workspace/project-workspace-shell/project-workspace-shell.component').then(
        (m) => m.ProjectWorkspaceShellComponent,
      ),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      {
        path: 'overview',
        loadComponent: () =>
          import('./project-workspace/tabs/project-overview-tab/project-overview-tab.component').then(
            (m) => m.ProjectOverviewTabComponent,
          ),
      },
      {
        path: 'work-items',
        loadComponent: () =>
          import('./project-workspace/tabs/project-wbs-tab/project-wbs-tab.component').then(
            (m) => m.ProjectWbsTabComponent,
          ),
      },
      {
        path: 'tasks',
        loadComponent: () =>
          import('./project-workspace/tabs/project-tasks-tab/project-tasks-tab.component').then(
            (m) => m.ProjectTasksTabComponent,
          ),
      },
      {
        path: 'budget',
        loadComponent: () =>
          import('./project-workspace/tabs/project-budget-tab/project-budget-tab.component').then(
            (m) => m.ProjectBudgetTabComponent,
          ),
      },
      {
        path: 'timesheets',
        loadComponent: () =>
          import('./project-workspace/tabs/project-timesheets-tab/project-timesheets-tab.component').then(
            (m) => m.ProjectTimesheetsTabComponent,
          ),
      },
      {
        path: 'subcontracts',
        loadComponent: () =>
          import('./project-workspace/tabs/project-subcontracts-tab/project-subcontracts-tab.component').then(
            (m) => m.ProjectSubcontractsTabComponent,
          ),
      },
      {
        path: 'change-requests',
        loadComponent: () =>
          import('./project-workspace/tabs/project-change-orders-tab/project-change-orders-tab.component').then(
            (m) => m.ProjectChangeOrdersTabComponent,
          ),
      },
      {
        path: 'billing',
        loadComponent: () =>
          import('./project-workspace/tabs/project-billing-tab/project-billing-tab.component').then(
            (m) => m.ProjectBillingTabComponent,
          ),
      },
      {
        path: 'documents',
        loadComponent: () =>
          import('./project-workspace/tabs/project-documents-tab/project-documents-tab.component').then(
            (m) => m.ProjectDocumentsTabComponent,
          ),
      },
    ],
  },
];
