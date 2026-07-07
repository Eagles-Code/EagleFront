import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** CRM lead permissions — aligned with `crm.lead` in permission-catalog. */
export const CRM_LEAD_PERMISSIONS = {
  view: buildEaglePermissionCode('crm.lead', 'View'),
  create: buildEaglePermissionCode('crm.lead', 'Create'),
  edit: buildEaglePermissionCode('crm.lead', 'Edit'),
  delete: buildEaglePermissionCode('crm.lead', 'Delete'),
  approve: buildEaglePermissionCode('crm.lead', 'Approve'),
} as const;

export const CRM_OPPORTUNITY_PERMISSIONS = {
  view: buildEaglePermissionCode('crm.opportunity', 'View'),
  create: buildEaglePermissionCode('crm.opportunity', 'Create'),
  edit: buildEaglePermissionCode('crm.opportunity', 'Edit'),
  delete: buildEaglePermissionCode('crm.opportunity', 'Delete'),
  approve: buildEaglePermissionCode('crm.opportunity', 'Approve'),
} as const;

export const CRM_ACTIVITY_PERMISSIONS = {
  view: buildEaglePermissionCode('crm.activity', 'View'),
  create: buildEaglePermissionCode('crm.activity', 'Create'),
  edit: buildEaglePermissionCode('crm.activity', 'Edit'),
  delete: buildEaglePermissionCode('crm.activity', 'Delete'),
} as const;

export const CRM_PIPELINE_PERMISSIONS = {
  view: buildEaglePermissionCode('crm.pipeline', 'View'),
  edit: buildEaglePermissionCode('crm.pipeline', 'Edit'),
} as const;

export const CRM_DASHBOARD_PERMISSIONS = {
  view: buildEaglePermissionCode('crm.dashboard', 'View'),
} as const;

export const CRM_REPORT_PERMISSIONS = {
  view: buildEaglePermissionCode('crm.report', 'View'),
} as const;

/** Any CRM view permission — for shell nav visibility. */
export const CRM_NAV_VIEW_PERMISSIONS = [
  CRM_DASHBOARD_PERMISSIONS.view,
  CRM_LEAD_PERMISSIONS.view,
  CRM_OPPORTUNITY_PERMISSIONS.view,
  CRM_ACTIVITY_PERMISSIONS.view,
  CRM_REPORT_PERMISSIONS.view,
] as const;
