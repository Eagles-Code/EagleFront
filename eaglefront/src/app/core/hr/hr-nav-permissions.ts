import { ATTENDANCE_PERMISSIONS } from './attendance-permissions';
import {
  DEPARTMENT_PERMISSIONS,
} from './department-permissions';
import { JOB_TITLE_API_PERMISSION_ALIASES } from './job-title-permissions';
import { LEAVE_REQUEST_NAV_PERMISSION_ALIASES } from './leave-request-permissions';
import { LEAVE_TYPE_API_PERMISSION_ALIASES } from './leave-type-permissions';
import { PAYROLL_API_PERMISSION_ALIASES } from './payroll-permissions';

/** Sidebar: show Departments when the user has any department access. */
export const DEPARTMENT_NAV_PERMISSION_ALIASES: readonly string[] = [
  DEPARTMENT_PERMISSIONS.view,
  DEPARTMENT_PERMISSIONS.create,
  DEPARTMENT_PERMISSIONS.edit,
  DEPARTMENT_PERMISSIONS.delete,
  'hr.department.view',
  'hr.department.create',
  'Hr.Department.View',
  'HR.Department.View',
] as const;

/** Sidebar: show Job titles when the user has any job title access. */
export const JOB_TITLE_NAV_PERMISSION_ALIASES: readonly string[] = JOB_TITLE_API_PERMISSION_ALIASES;

export const EMPLOYEE_NAV_PERMISSION_ALIASES: readonly string[] = [
  'Hr.Employee.View',
  'Hr.Employee.Create',
  'Hr.Employee.Edit',
  'hr.employee.view',
  'HR.Employee.View',
] as const;

export const PAYROLL_NAV_PERMISSION_ALIASES: readonly string[] = PAYROLL_API_PERMISSION_ALIASES;

export const ATTENDANCE_NAV_PERMISSION_ALIASES: readonly string[] = [
  ATTENDANCE_PERMISSIONS.view,
  ATTENDANCE_PERMISSIONS.create,
  ATTENDANCE_PERMISSIONS.edit,
  ATTENDANCE_PERMISSIONS.delete,
  'hr.attendance.view',
  'Hr.Attendance.View',
  'HR.Attendance.View',
] as const;

/** Sidebar: show leave types when the user has any leave-type access. */
export const LEAVE_TYPE_NAV_PERMISSION_ALIASES: readonly string[] = LEAVE_TYPE_API_PERMISSION_ALIASES;

/** Sidebar: show leave requests when the user has any leave-request access. */
export const LEAVE_REQUEST_NAV_PERMISSION_ALIASES_FOR_HR: readonly string[] = LEAVE_REQUEST_NAV_PERMISSION_ALIASES;

export const HR_REQUEST_NAV_PERMISSION_ALIASES: readonly string[] = [
  'hr.loan-request.view',
  'hr.mission-request.view',
  'hr.overtime-request.view',
  'hr.permission-request.view',
  'hr.attendance-adjustment.view',
  'hr.allowance-request.view',
  'hr.certificate-request.view',
  'hr.shift-change-request.view',
  'Hr.LoanRequest.View',
  'Hr.MissionRequest.View',
  'Hr.OvertimeRequest.View',
] as const;

export const HR_APPROVAL_NAV_PERMISSION_ALIASES: readonly string[] = [
  'platform.approval.view',
  'hr.leave-request.approve',
  'hr.loan-request.approve',
  'hr.mission-request.approve',
  'hr.overtime-request.approve',
  'hr.permission-request.approve',
  'hr.attendance-adjustment.approve',
  'hr.allowance-request.approve',
  'hr.certificate-request.approve',
  'hr.shift-change-request.approve',
  'hr.leave-request.edit',
  'hr.loan-request.edit',
  'hr.mission-request.edit',
  'hr.overtime-request.edit',
  'hr.permission-request.edit',
  'hr.attendance-adjustment.edit',
  'hr.allowance-request.edit',
  'hr.certificate-request.edit',
  'hr.shift-change-request.edit',
] as const;

export const HR_SETTINGS_NAV_PERMISSION_ALIASES: readonly string[] = [
  'hr.settings.view',
  'hr.settings.edit',
  'core.settings.view',
  'Core.Settings.View',
] as const;

export const HR_PUBLIC_HOLIDAY_NAV_PERMISSION_ALIASES: readonly string[] = [
  'hr.public-holiday.view',
  'hr.public-holiday.create',
  'hr.public-holiday.edit',
] as const;

export const HR_ADVANCED_NAV_PERMISSION_ALIASES: readonly string[] = [
  'hr.performance.view',
  'hr.training.view',
  'hr.disciplinary.view',
  'hr.org-chart.view',
] as const;

/** Any HR module permission — used to show the HR section when at least one link is available. */
export const HR_SECTION_NAV_PERMISSION_ALIASES: readonly string[] = [
  ...DEPARTMENT_NAV_PERMISSION_ALIASES,
  ...JOB_TITLE_NAV_PERMISSION_ALIASES,
  ...EMPLOYEE_NAV_PERMISSION_ALIASES,
  ...PAYROLL_NAV_PERMISSION_ALIASES,
  ...ATTENDANCE_NAV_PERMISSION_ALIASES,
  ...LEAVE_REQUEST_NAV_PERMISSION_ALIASES_FOR_HR,
  ...LEAVE_TYPE_NAV_PERMISSION_ALIASES,
  ...HR_REQUEST_NAV_PERMISSION_ALIASES,
  ...HR_APPROVAL_NAV_PERMISSION_ALIASES,
  ...HR_SETTINGS_NAV_PERMISSION_ALIASES,
  ...HR_PUBLIC_HOLIDAY_NAV_PERMISSION_ALIASES,
  ...HR_ADVANCED_NAV_PERMISSION_ALIASES,
] as const;
