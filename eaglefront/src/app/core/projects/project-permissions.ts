import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** Projects API permissions (`projects.project.*` / `Projects.Project.*`). */
export const PROJECT_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project', 'View'),
  create: buildEaglePermissionCode('projects.project', 'Create'),
  edit: buildEaglePermissionCode('projects.project', 'Edit'),
  approve: buildEaglePermissionCode('projects.project', 'Approve'),
} as const;

export const PROJECT_SUMMARY_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-summary', 'View'),
} as const;

export const PROJECT_WORK_ITEM_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-work-item', 'View'),
  create: buildEaglePermissionCode('projects.project-work-item', 'Create'),
  edit: buildEaglePermissionCode('projects.project-work-item', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-work-item', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-work-item', 'Approve'),
} as const;

export const PROJECT_TASK_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-task', 'View'),
  create: buildEaglePermissionCode('projects.project-task', 'Create'),
  edit: buildEaglePermissionCode('projects.project-task', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-task', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-task', 'Approve'),
} as const;

export const PROJECT_MILESTONE_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-milestone', 'View'),
  create: buildEaglePermissionCode('projects.project-milestone', 'Create'),
  edit: buildEaglePermissionCode('projects.project-milestone', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-milestone', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-milestone', 'Approve'),
} as const;

export const PROJECT_BUDGET_LINE_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-budget-line', 'View'),
  create: buildEaglePermissionCode('projects.project-budget-line', 'Create'),
  edit: buildEaglePermissionCode('projects.project-budget-line', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-budget-line', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-budget-line', 'Approve'),
} as const;

export const PROJECT_TIMESHEET_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-timesheet', 'View'),
  create: buildEaglePermissionCode('projects.project-timesheet', 'Create'),
  edit: buildEaglePermissionCode('projects.project-timesheet', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-timesheet', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-timesheet', 'Approve'),
} as const;

export const PROJECT_RESOURCE_ALLOCATION_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-resource-allocation', 'View'),
  create: buildEaglePermissionCode('projects.project-resource-allocation', 'Create'),
  edit: buildEaglePermissionCode('projects.project-resource-allocation', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-resource-allocation', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-resource-allocation', 'Approve'),
} as const;

export const PROJECT_CHANGE_REQUEST_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-change-request', 'View'),
  create: buildEaglePermissionCode('projects.project-change-request', 'Create'),
  edit: buildEaglePermissionCode('projects.project-change-request', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-change-request', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-change-request', 'Approve'),
} as const;

export const PROJECT_PROGRESS_CLAIM_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-progress-claim', 'View'),
  create: buildEaglePermissionCode('projects.project-progress-claim', 'Create'),
  edit: buildEaglePermissionCode('projects.project-progress-claim', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-progress-claim', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-progress-claim', 'Approve'),
} as const;

export const PROJECT_SUBCONTRACT_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-subcontract-agreement', 'View'),
  create: buildEaglePermissionCode('projects.project-subcontract-agreement', 'Create'),
  edit: buildEaglePermissionCode('projects.project-subcontract-agreement', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-subcontract-agreement', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-subcontract-agreement', 'Approve'),
} as const;

export const PROJECT_SUBCONTRACT_VALUATION_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-subcontract-valuation', 'View'),
  create: buildEaglePermissionCode('projects.project-subcontract-valuation', 'Create'),
  edit: buildEaglePermissionCode('projects.project-subcontract-valuation', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-subcontract-valuation', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-subcontract-valuation', 'Approve'),
} as const;

export const PROJECT_RISK_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-risk', 'View'),
  create: buildEaglePermissionCode('projects.project-risk', 'Create'),
  edit: buildEaglePermissionCode('projects.project-risk', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-risk', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-risk', 'Approve'),
} as const;

/** Document library uses parent project view/edit permissions on the API. */
export const PROJECT_DOCUMENT_PERMISSIONS = PROJECT_PERMISSIONS;

export const PROJECT_COST_CATEGORY_PERMISSIONS = {
  view: buildEaglePermissionCode('projects.project-cost-category', 'View'),
  create: buildEaglePermissionCode('projects.project-cost-category', 'Create'),
  edit: buildEaglePermissionCode('projects.project-cost-category', 'Edit'),
  delete: buildEaglePermissionCode('projects.project-cost-category', 'Delete'),
  approve: buildEaglePermissionCode('projects.project-cost-category', 'Approve'),
} as const;

export function authHasProjectPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}

/** Create actions are allowed when the user has Create or Edit on the resource. */
export function authCanCreateOrEditProjectResource(
  auth: AuthService,
  createCode: string,
  editCode: string,
): boolean {
  return authHasProjectPermission(auth, createCode) || authHasProjectPermission(auth, editCode);
}
