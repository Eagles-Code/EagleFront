import { HttpErrorResponse } from '@angular/common/http';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import type { LeaveRequestStatus } from '../../core/models/leave-request.model';

export function resolveLeaveRequestError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('leaveRequests.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('leaveRequests.errorNetwork');
    }
  }
  return i18n.translate('leaveRequests.errorGeneric');
}

export function leaveRequestStatusLabelKey(status: LeaveRequestStatus): string {
  switch (status) {
    case 2:
      return 'leaveRequests.statusApproved';
    case 3:
      return 'leaveRequests.statusRejected';
    case 4:
      return 'leaveRequests.statusCancelled';
    default:
      return 'leaveRequests.statusPending';
  }
}

export function leaveRequestStatusBadgeClass(status: LeaveRequestStatus): string {
  switch (status) {
    case 2:
      return 'lr-status lr-status--approved';
    case 3:
      return 'lr-status lr-status--rejected';
    case 4:
      return 'lr-status lr-status--cancelled';
    default:
      return 'lr-status lr-status--pending';
  }
}

export function formatLeaveRequestDate(value: string | null | undefined, lang: string): string {
  if (!value) {
    return '—';
  }
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(lang === 'en' ? 'en' : 'ar', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatLeaveRequestDateTime(value: string | null | undefined, lang: string): string {
  if (!value) {
    return '—';
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(lang === 'en' ? 'en' : 'ar', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatLeaveRequestFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 KB';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.ceil(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function calculateInclusiveDays(fromDate: string, toDate: string): number {
  if (!fromDate || !toDate) {
    return 0;
  }
  const from = new Date(`${fromDate}T00:00:00`);
  const to = new Date(`${toDate}T00:00:00`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) {
    return 0;
  }
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
}
