import type { PagedResult } from '../models/api-response.model';
import type {
  LeaveRequestAttachmentDto,
  LeaveRequestBalanceSummaryDto,
  LeaveRequestDetailDto,
  LeaveRequestListItemDto,
  LeaveRequestStatus,
} from '../models/leave-request.model';
import { normalizeDateOnlyField } from './attendance-dto-normalize';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function nullableStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = str(o, camel, pascal).trim();
  return v ? v : null;
}

function guid(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = str(o, camel, pascal);
  return normalizeGuidString(v) || v;
}

function nullableGuid(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = nullableStr(o, camel, pascal);
  return v ? normalizeGuidString(v) || v : null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function status(o: Record<string, unknown>): LeaveRequestStatus {
  const value = num(o, 'status', 'Status', 1);
  return value === 2 || value === 3 || value === 4 ? value : 1;
}

function object(raw: unknown): Record<string, unknown> {
  return (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
}

export function normalizeLeaveRequestListItem(raw: unknown): LeaveRequestListItemDto {
  const o = object(raw);
  const leaveTypeNameAr =
    str(o, 'leaveTypeNameAr', 'LeaveTypeNameAr') ||
    str(o, 'leaveTypeAr', 'LeaveTypeAr') ||
    str(o, 'leaveTypeName', 'LeaveTypeName') ||
    str(o, 'nameAr', 'NameAr');
  const leaveTypeNameEn =
    str(o, 'leaveTypeNameEn', 'LeaveTypeNameEn') ||
    str(o, 'leaveTypeEn', 'LeaveTypeEn') ||
    str(o, 'leaveTypeName', 'LeaveTypeName') ||
    str(o, 'nameEn', 'NameEn');
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    employeePublicId: guid(o, 'employeePublicId', 'EmployeePublicId'),
    employeeCode: str(o, 'employeeCode', 'EmployeeCode'),
    employeeNameAr: str(o, 'employeeNameAr', 'EmployeeNameAr'),
    employeeNameEn: str(o, 'employeeNameEn', 'EmployeeNameEn'),
    departmentPublicId: nullableGuid(o, 'departmentPublicId', 'DepartmentPublicId'),
    departmentNameAr: nullableStr(o, 'departmentNameAr', 'DepartmentNameAr'),
    departmentNameEn: nullableStr(o, 'departmentNameEn', 'DepartmentNameEn'),
    leaveTypePublicId: guid(o, 'leaveTypePublicId', 'LeaveTypePublicId'),
    leaveTypeNameAr,
    leaveTypeNameEn,
    fromDate: normalizeDateOnlyField(str(o, 'fromDate', 'FromDate')),
    toDate: normalizeDateOnlyField(str(o, 'toDate', 'ToDate')),
    requestedDays: num(o, 'requestedDays', 'RequestedDays'),
    status: status(o),
    attachmentCount: num(o, 'attachmentCount', 'AttachmentCount'),
  };
}

export function normalizeLeaveRequestBalanceSummary(raw: unknown): LeaveRequestBalanceSummaryDto | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const o = object(raw);
  return {
    employeePublicId: guid(o, 'employeePublicId', 'EmployeePublicId'),
    leaveTypePublicId: guid(o, 'leaveTypePublicId', 'LeaveTypePublicId'),
    year: num(o, 'year', 'Year', new Date().getFullYear()),
    annualBalanceDays: num(o, 'annualBalanceDays', 'AnnualBalanceDays'),
    usedDays: num(o, 'usedDays', 'UsedDays'),
    availableDays: num(o, 'availableDays', 'AvailableDays'),
    requestedDays: num(o, 'requestedDays', 'RequestedDays'),
    remainingAfterRequestDays: num(o, 'remainingAfterRequestDays', 'RemainingAfterRequestDays'),
  };
}

export function normalizeLeaveRequestDetail(raw: unknown): LeaveRequestDetailDto {
  const o = object(raw);
  const base = normalizeLeaveRequestListItem(raw);
  return {
    ...base,
    jobTitlePublicId: nullableGuid(o, 'jobTitlePublicId', 'JobTitlePublicId'),
    jobTitleNameAr: nullableStr(o, 'jobTitleNameAr', 'JobTitleNameAr'),
    jobTitleNameEn: nullableStr(o, 'jobTitleNameEn', 'JobTitleNameEn'),
    reason: nullableStr(o, 'reason', 'Reason'),
    approvedByUserPublicId: nullableGuid(o, 'approvedByUserPublicId', 'ApprovedByUserPublicId'),
    approvedAt: nullableStr(o, 'approvedAt', 'ApprovedAt'),
    createdAt: nullableStr(o, 'createdAt', 'CreatedAt'),
    balanceSummary: normalizeLeaveRequestBalanceSummary(o['balanceSummary'] ?? o['BalanceSummary']),
  };
}

export function normalizeLeaveRequestAttachment(raw: unknown): LeaveRequestAttachmentDto {
  const o = object(raw);
  return {
    publicId: guid(o, 'publicId', 'PublicId'),
    leaveRequestPublicId: guid(o, 'leaveRequestPublicId', 'LeaveRequestPublicId'),
    fileName: str(o, 'fileName', 'FileName'),
    filePath: str(o, 'filePath', 'FilePath'),
    fileSize: num(o, 'fileSize', 'FileSize'),
    uploadedAt: str(o, 'uploadedAt', 'UploadedAt'),
  };
}

export function normalizeLeaveRequestAttachmentList(raw: unknown): LeaveRequestAttachmentDto[] {
  return Array.isArray(raw) ? raw.map((row) => normalizeLeaveRequestAttachment(row)) : [];
}

export function normalizePagedLeaveRequestResult(raw: unknown): PagedResult<LeaveRequestListItemDto> {
  if (Array.isArray(raw)) {
    const items = raw.map((row) => normalizeLeaveRequestListItem(row));
    return {
      items,
      pageNumber: 1,
      pageSize: items.length || 10,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    };
  }

  const o = object(raw);
  const rawItems = o['items'] ?? o['Items'];
  const items = Array.isArray(rawItems) ? rawItems.map((row) => normalizeLeaveRequestListItem(row)) : [];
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

export function extractCreatedLeaveRequestPublicId(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    return normalizeGuidString(raw.trim()) || raw.trim();
  }
  const o = object(raw);
  const pid = str(o, 'publicId', 'PublicId') || str(o, 'value', 'Value');
  return pid ? normalizeGuidString(pid) || pid : '';
}
