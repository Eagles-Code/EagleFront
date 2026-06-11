import type { AuthService } from '../auth/auth.service';
import type { HrRequestType } from '../models/hr-request.model';
import { HR_REQUEST_TYPE } from '../models/hr-request.model';

export const HR_REQUEST_PERMISSIONS = {
  view: 'hr.loan-request.view',
  create: 'hr.loan-request.create',
  edit: 'hr.loan-request.edit',
  delete: 'hr.loan-request.delete',
} as const;

const VIEW_ALIASES = [
  'hr.loan-request.view',
  'hr.mission-request.view',
  'hr.overtime-request.view',
  'hr.permission-request.view',
  'hr.attendance-adjustment.view',
  'hr.allowance-request.view',
  'hr.certificate-request.view',
  'hr.shift-change-request.view',
] as const;

const CREATE_ALIASES = [
  'hr.loan-request.create',
  'hr.mission-request.create',
  'hr.overtime-request.create',
  'hr.permission-request.create',
  'hr.attendance-adjustment.create',
  'hr.allowance-request.create',
  'hr.certificate-request.create',
  'hr.shift-change-request.create',
] as const;

const EDIT_ALIASES = [
  'hr.loan-request.edit',
  'hr.mission-request.edit',
  'hr.overtime-request.edit',
  'hr.permission-request.edit',
  'hr.attendance-adjustment.edit',
  'hr.allowance-request.edit',
  'hr.certificate-request.edit',
  'hr.shift-change-request.edit',
] as const;

function hasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((code) => auth.hasPermission(code) || auth.tokenHasPermission(code));
}

export function authHasHrRequestView(auth: AuthService): boolean {
  return hasAny(auth, VIEW_ALIASES);
}

export function authHasHrRequestCreate(auth: AuthService): boolean {
  return hasAny(auth, CREATE_ALIASES);
}

export function authHasHrRequestEdit(auth: AuthService): boolean {
  return hasAny(auth, EDIT_ALIASES);
}

const CREATE_BY_TYPE: Record<HrRequestType, string> = {
  [HR_REQUEST_TYPE.loan]: 'hr.loan-request.create',
  [HR_REQUEST_TYPE.mission]: 'hr.mission-request.create',
  [HR_REQUEST_TYPE.overtime]: 'hr.overtime-request.create',
  [HR_REQUEST_TYPE.permission]: 'hr.permission-request.create',
  [HR_REQUEST_TYPE.attendanceAdjustment]: 'hr.attendance-adjustment.create',
  [HR_REQUEST_TYPE.allowance]: 'hr.allowance-request.create',
  [HR_REQUEST_TYPE.certificate]: 'hr.certificate-request.create',
  [HR_REQUEST_TYPE.shiftChange]: 'hr.shift-change-request.create',
};

const EDIT_BY_TYPE: Record<HrRequestType, string> = {
  [HR_REQUEST_TYPE.loan]: 'hr.loan-request.edit',
  [HR_REQUEST_TYPE.mission]: 'hr.mission-request.edit',
  [HR_REQUEST_TYPE.overtime]: 'hr.overtime-request.edit',
  [HR_REQUEST_TYPE.permission]: 'hr.permission-request.edit',
  [HR_REQUEST_TYPE.attendanceAdjustment]: 'hr.attendance-adjustment.edit',
  [HR_REQUEST_TYPE.allowance]: 'hr.allowance-request.edit',
  [HR_REQUEST_TYPE.certificate]: 'hr.certificate-request.edit',
  [HR_REQUEST_TYPE.shiftChange]: 'hr.shift-change-request.edit',
};

export function authHasHrRequestCreateForType(auth: AuthService, type: HrRequestType): boolean {
  const code = CREATE_BY_TYPE[type];
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}

export function authHasHrRequestEditForType(auth: AuthService, type: HrRequestType): boolean {
  const code = EDIT_BY_TYPE[type];
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
