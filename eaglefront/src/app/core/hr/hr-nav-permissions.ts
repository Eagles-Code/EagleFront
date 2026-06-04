import { ATTENDANCE_PERMISSIONS } from './attendance-permissions';
import {
  DEPARTMENT_PERMISSIONS,
} from './department-permissions';
import { JOB_TITLE_API_PERMISSION_ALIASES } from './job-title-permissions';
import { LEAVE_REQUEST_NAV_PERMISSION_ALIASES } from './leave-request-permissions';
import { LEAVE_TYPE_API_PERMISSION_ALIASES } from './leave-type-permissions';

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

export const PAYROLL_NAV_PERMISSION_ALIASES: readonly string[] = [
  'Hr.Payroll.View',
  'hr.payroll.view',
  'HR.Payroll.View',
] as const;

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

/** Any HR module permission — used to show the HR section when at least one link is available. */
export const HR_SECTION_NAV_PERMISSION_ALIASES: readonly string[] = [
  ...DEPARTMENT_NAV_PERMISSION_ALIASES,
  ...JOB_TITLE_NAV_PERMISSION_ALIASES,
  ...EMPLOYEE_NAV_PERMISSION_ALIASES,
  ...PAYROLL_NAV_PERMISSION_ALIASES,
  ...ATTENDANCE_NAV_PERMISSION_ALIASES,
  ...LEAVE_REQUEST_NAV_PERMISSION_ALIASES_FOR_HR,
  ...LEAVE_TYPE_NAV_PERMISSION_ALIASES,
] as const;
