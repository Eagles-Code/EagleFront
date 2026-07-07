import { Routes } from '@angular/router';

export const CRM_ROUTE_BASE = 'crm';

export function crmAppPath(suffix = ''): string {
  const base = `/app/${CRM_ROUTE_BASE}`;
  if (!suffix) {
    return base;
  }
  const path = suffix.startsWith('/') ? suffix.slice(1) : suffix;
  return `${base}/${path}`;
}

export const CRM_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./dashboard/crm-dashboard.component').then((m) => m.CrmDashboardComponent),
  },
  {
    path: 'leads',
    loadComponent: () =>
      import('./leads/lead-management/lead-management.component').then((m) => m.LeadManagementComponent),
  },
  {
    path: 'leads/new',
    loadComponent: () =>
      import('./leads/add-edit-lead/add-edit-lead.component').then((m) => m.AddEditLeadComponent),
  },
  {
    path: 'leads/:publicId/edit',
    loadComponent: () =>
      import('./leads/add-edit-lead/add-edit-lead.component').then((m) => m.AddEditLeadComponent),
  },
  {
    path: 'leads/:publicId/convert',
    loadComponent: () =>
      import('./leads/convert-lead-wizard/convert-lead-wizard.component').then(
        (m) => m.ConvertLeadWizardComponent,
      ),
  },
  {
    path: 'leads/:publicId',
    loadComponent: () =>
      import('./leads/lead-detail/lead-detail.component').then((m) => m.LeadDetailComponent),
  },
  {
    path: 'pipeline',
    loadComponent: () =>
      import('./pipeline/pipeline-board/pipeline-board.component').then((m) => m.PipelineBoardComponent),
  },
  {
    path: 'opportunities/new',
    loadComponent: () =>
      import('./opportunities/add-edit-opportunity/add-edit-opportunity.component').then(
        (m) => m.AddEditOpportunityComponent,
      ),
  },
  {
    path: 'opportunities/:publicId/edit',
    loadComponent: () =>
      import('./opportunities/add-edit-opportunity/add-edit-opportunity.component').then(
        (m) => m.AddEditOpportunityComponent,
      ),
  },
  {
    path: 'opportunities/:publicId',
    loadComponent: () =>
      import('./opportunities/opportunity-detail/opportunity-detail.component').then(
        (m) => m.OpportunityDetailComponent,
      ),
  },
  {
    path: 'activities',
    pathMatch: 'full',
    redirectTo: 'activities/calendar',
  },
  {
    path: 'activities/calendar',
    loadComponent: () =>
      import('./activities/activities-calendar/activities-calendar.component').then(
        (m) => m.ActivitiesCalendarComponent,
      ),
  },
  {
    path: 'activities/list',
    loadComponent: () =>
      import('./activities/activities-list/activities-list.component').then((m) => m.ActivitiesListComponent),
  },
  {
    path: 'reports',
    loadComponent: () =>
      import('./reports/crm-reports/crm-reports.component').then((m) => m.CrmReportsComponent),
  },
];
