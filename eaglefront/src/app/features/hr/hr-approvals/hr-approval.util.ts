import { HttpErrorResponse } from '@angular/common/http';
import { resolveApiError } from '../../../core/api/resolve-api-error.util';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import type { I18nService } from '../../../core/i18n/i18n.service';
import type { HrApprovalRow } from '../../../core/models/hr-approval.model';
import type { HrRequestListItemDto } from '../../../core/models/hr-request.model';
import { HR_REQUEST_STATUS } from '../../../core/models/hr-request.model';
import type { LeaveRequestListItemDto } from '../../../core/models/leave-request.model';
import {
  formatLeaveRequestDate,
  leaveRequestStatusBadgeClass,
  leaveRequestStatusLabelKey,
} from '../leave-request.util';
import {
  formatHrRequestDate,
  hrRequestStatusBadgeClass,
  hrRequestStatusLabel,
  hrRequestTypeCellClass,
  hrRequestTypeLabel,
} from '../hr-request.util';

export function mapHrRequestToApprovalRow(row: HrRequestListItemDto, lang: string): HrApprovalRow {
  const ar = row.employeeNameAr;
  const en = row.employeeNameEn;
  const employeeLabel = lang === 'en' ? en || ar || row.employeeCode : ar || en || row.employeeCode;
  return {
    source: 'hr-request',
    publicId: row.publicId,
    typeLabel: hrRequestTypeLabel(row.requestType, lang),
    typeBadgeClass: hrRequestTypeCellClass(row.requestType),
    employeeLabel,
    subtitle: row.title,
    dateLabel: formatHrRequestDate(row.createdAt, lang),
    amount: row.amount,
    status: row.status,
    statusLabel: hrRequestStatusLabel(row.status, lang),
    statusBadgeClass: hrRequestStatusBadgeClass(row.status),
    sortDate: row.createdAt ?? '',
    hrRequestType: row.requestType,
  };
}

export function mapLeaveRequestToApprovalRow(row: LeaveRequestListItemDto, lang: string, i18n: I18nService): HrApprovalRow {
  const ar = row.employeeNameAr;
  const en = row.employeeNameEn;
  const employeeLabel = lang === 'en' ? en || ar || row.employeeCode : ar || en || row.employeeCode;
  const leaveTypeName = lang === 'en' ? row.leaveTypeNameEn || row.leaveTypeNameAr : row.leaveTypeNameAr || row.leaveTypeNameEn;
  const from = formatLeaveRequestDate(row.fromDate, lang);
  const to = formatLeaveRequestDate(row.toDate, lang);
  return {
    source: 'leave-request',
    publicId: row.publicId,
    typeLabel: i18n.translate('hrApprovals.sourceLeaveRequest'),
    typeBadgeClass: 'hr-type-cell hr-type-cell--leave',
    employeeLabel,
    subtitle: leaveTypeName || null,
    dateLabel: from === to ? from : `${from} – ${to}`,
    amount: null,
    status: row.status,
    statusLabel: i18n.translate(leaveRequestStatusLabelKey(row.status)),
    statusBadgeClass: leaveRequestStatusBadgeClass(row.status),
    sortDate: row.fromDate,
  };
}

export function hrApprovalSourceBadgeClass(source: HrApprovalRow['source']): string {
  return source === 'leave-request' ? 'hr-type-cell hr-type-cell--leave' : 'hr-type-cell';
}

export function isHrApprovalPending(row: HrApprovalRow): boolean {
  if (row.source === 'hr-request') {
    return row.status === HR_REQUEST_STATUS.pendingApproval;
  }
  return row.status === 1;
}

export function resolveHrApprovalError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('hrApprovals.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('hrApprovals.errorNetwork');
    }
  }
  return i18n.translate('hrApprovals.errorGeneric');
}
