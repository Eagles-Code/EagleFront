import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** HR job titles API permissions (`hr.job-title.*` / `Hr.JobTitle.*`). */
export const JOB_TITLE_PERMISSIONS = {
  view: buildEaglePermissionCode('hr.job-title', 'View'),
  create: buildEaglePermissionCode('hr.job-title', 'Create'),
  edit: buildEaglePermissionCode('hr.job-title', 'Edit'),
  delete: buildEaglePermissionCode('hr.job-title', 'Delete'),
} as const;

const VIEW_ALIASES: readonly string[] = [
  JOB_TITLE_PERMISSIONS.view,
  'hr.job-title.view',
  'Hr.JobTitle.View',
  'HR.JobTitle.View',
];

const CREATE_ALIASES: readonly string[] = [
  JOB_TITLE_PERMISSIONS.create,
  'hr.job-title.create',
  'Hr.JobTitle.Create',
  'HR.JobTitle.Create',
];

const EDIT_ALIASES: readonly string[] = [
  JOB_TITLE_PERMISSIONS.edit,
  'hr.job-title.edit',
  'Hr.JobTitle.Edit',
  'HR.JobTitle.Edit',
];

const DELETE_ALIASES: readonly string[] = [
  JOB_TITLE_PERMISSIONS.delete,
  'hr.job-title.delete',
  'Hr.JobTitle.Delete',
  'HR.JobTitle.Delete',
];

/** Sidebar + JWT/profile: any job-title permission. */
export const JOB_TITLE_API_PERMISSION_ALIASES: readonly string[] = [
  ...VIEW_ALIASES,
  ...CREATE_ALIASES,
  ...EDIT_ALIASES,
  ...DELETE_ALIASES,
];

function authHasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

export function authHasJobTitlePermission(auth: AuthService, code: string): boolean {
  if (code === JOB_TITLE_PERMISSIONS.view) {
    return authHasAny(auth, VIEW_ALIASES);
  }
  if (code === JOB_TITLE_PERMISSIONS.create) {
    return authHasAny(auth, CREATE_ALIASES);
  }
  if (code === JOB_TITLE_PERMISSIONS.edit) {
    return authHasAny(auth, EDIT_ALIASES);
  }
  if (code === JOB_TITLE_PERMISSIONS.delete) {
    return authHasAny(auth, DELETE_ALIASES);
  }
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}

export function authHasAnyJobTitleAccess(auth: AuthService): boolean {
  return authHasAny(auth, JOB_TITLE_API_PERMISSION_ALIASES);
}
