import type { PagedResult } from '../models/api-response.model';
import type {
  AttendanceDetailDto,
  AttendanceListItemDto,
  AttendanceStatus,
} from '../models/attendance.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s || null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback: number): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function statusNum(o: Record<string, unknown>): AttendanceStatus {
  const n = num(o, 'status', 'Status', 1);
  if (n >= 1 && n <= 6) {
    return n as AttendanceStatus;
  }
  return 1;
}

function employeeFields(o: Record<string, unknown>): Partial<AttendanceListItemDto> {
  const nested = o['employee'] ?? o['Employee'];
  const nestedO =
    nested && typeof nested === 'object' ? (nested as Record<string, unknown>) : null;

  const employeePublicId =
    strNull(o, 'employeePublicId', 'EmployeePublicId') ??
    (nestedO ? strNull(nestedO, 'publicId', 'PublicId') : null);

  return {
    employeePublicId: employeePublicId
      ? normalizeGuidString(employeePublicId) || employeePublicId
      : '',
    employeeCode:
      strNull(o, 'employeeCode', 'EmployeeCode') ??
      (nestedO ? strNull(nestedO, 'employeeCode', 'EmployeeCode') : null),
    firstNameAr:
      strNull(o, 'firstNameAr', 'FirstNameAr') ??
      (nestedO ? strNull(nestedO, 'firstNameAr', 'FirstNameAr') : null),
    firstNameEn:
      strNull(o, 'firstNameEn', 'FirstNameEn') ??
      (nestedO ? strNull(nestedO, 'firstNameEn', 'FirstNameEn') : null),
    lastNameAr:
      strNull(o, 'lastNameAr', 'LastNameAr') ??
      (nestedO ? strNull(nestedO, 'lastNameAr', 'LastNameAr') : null),
    lastNameEn:
      strNull(o, 'lastNameEn', 'LastNameEn') ??
      (nestedO ? strNull(nestedO, 'lastNameEn', 'LastNameEn') : null),
    jobTitlePublicId:
      strNull(o, 'jobTitlePublicId', 'JobTitlePublicId') ??
      (nestedO ? strNull(nestedO, 'jobTitlePublicId', 'JobTitlePublicId') : null),
    departmentPublicId:
      strNull(o, 'departmentPublicId', 'DepartmentPublicId') ??
      (nestedO ? strNull(nestedO, 'departmentPublicId', 'DepartmentPublicId') : null),
    branchPublicId: strNull(o, 'branchPublicId', 'BranchPublicId'),
  };
}

export function normalizeAttendanceListItem(raw: unknown): AttendanceListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const emp = employeeFields(o);
  const workDate = str(o, 'workDate', 'WorkDate');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    employeePublicId: emp.employeePublicId ?? '',
    workDate,
    checkInAt: strNull(o, 'checkInAt', 'CheckInAt'),
    checkOutAt: strNull(o, 'checkOutAt', 'CheckOutAt'),
    status: statusNum(o),
    overtimeHours: numNull(o, 'overtimeHours', 'OvertimeHours'),
    notes: strNull(o, 'notes', 'Notes'),
    employeeCode: emp.employeeCode,
    firstNameAr: emp.firstNameAr,
    firstNameEn: emp.firstNameEn,
    lastNameAr: emp.lastNameAr,
    lastNameEn: emp.lastNameEn,
    jobTitlePublicId: emp.jobTitlePublicId,
    departmentPublicId: emp.departmentPublicId,
    branchPublicId: emp.branchPublicId,
  };
}

export function normalizeAttendanceDetail(raw: unknown): AttendanceDetailDto {
  const item = normalizeAttendanceListItem(raw);
  return {
    publicId: item.publicId,
    employeePublicId: item.employeePublicId,
    workDate: item.workDate,
    checkInAt: item.checkInAt,
    checkOutAt: item.checkOutAt,
    status: item.status,
    overtimeHours: item.overtimeHours,
    notes: item.notes,
  };
}

export function normalizePagedAttendanceResult(raw: unknown): PagedResult<AttendanceListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeAttendanceListItem(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }

  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems)
    ? rawItems.map((row) => normalizeAttendanceListItem(row))
    : [];

  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }

  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

export function extractCreatedAttendancePublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    const pid = str(o, 'publicId', 'PublicId') || str(o, 'value', 'Value');
    if (pid) {
      return normalizeGuidString(pid) || pid;
    }
  }
  return '';
}
