import type { AuthService } from '../auth/auth.service';
import type { HrRequestType } from '../models/hr-request.model';
import { HR_REQUEST_TYPE } from '../models/hr-request.model';
import { buildEaglePermissionCode, type PermissionAction } from './permission-catalog';

function authHasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((p) => auth.hasPermission(p) || auth.tokenHasPermission(p));
}

function authHasResourceAction(auth: AuthService, baseResourceCode: string, action: PermissionAction): boolean {
  const apiCode = buildEaglePermissionCode(baseResourceCode, action);
  const dotted = `${baseResourceCode}.${action.toLowerCase()}`;
  return authHasAny(auth, [apiCode, dotted]);
}

export function authHasModuleApprovePermission(auth: AuthService, baseResourceCode: string): boolean {
  return authHasResourceAction(auth, baseResourceCode, 'Approve');
}

export function authHasModuleViewPermission(auth: AuthService, baseResourceCode: string): boolean {
  return authHasResourceAction(auth, baseResourceCode, 'View');
}

export function authHasModulePrintPermission(auth: AuthService, baseResourceCode: string): boolean {
  return authHasResourceAction(auth, baseResourceCode, 'Print');
}

export function authHasModuleExportPermission(auth: AuthService, baseResourceCode: string): boolean {
  return authHasResourceAction(auth, baseResourceCode, 'Export');
}

const HR_REQUEST_APPROVE_BY_TYPE: Record<HrRequestType, string> = {
  [HR_REQUEST_TYPE.loan]: 'hr.loan-request',
  [HR_REQUEST_TYPE.mission]: 'hr.mission-request',
  [HR_REQUEST_TYPE.overtime]: 'hr.overtime-request',
  [HR_REQUEST_TYPE.permission]: 'hr.permission-request',
  [HR_REQUEST_TYPE.attendanceAdjustment]: 'hr.attendance-adjustment',
  [HR_REQUEST_TYPE.allowance]: 'hr.allowance-request',
  [HR_REQUEST_TYPE.certificate]: 'hr.certificate-request',
  [HR_REQUEST_TYPE.shiftChange]: 'hr.shift-change-request',
};

export function authHasHrRequestApproveForType(auth: AuthService, requestType: HrRequestType): boolean {
  const resource = HR_REQUEST_APPROVE_BY_TYPE[requestType];
  return authHasModuleApprovePermission(auth, resource);
}

export function authHasAnyHrRequestApprovePermission(auth: AuthService): boolean {
  return Object.values(HR_REQUEST_APPROVE_BY_TYPE).some((resource) =>
    authHasModuleApprovePermission(auth, resource),
  );
}
