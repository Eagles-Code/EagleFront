import type { I18nService } from '../../core/i18n/i18n.service';
import { HR_REQUEST_STATUS, HR_REQUEST_TYPE, type HrRequestStatus, type HrRequestType } from '../../core/models/hr-request.model';

export function hrRequestTypeLabel(type: HrRequestType, lang: string): string {
  const ar: Record<HrRequestType, string> = {
    [HR_REQUEST_TYPE.loan]: 'سلفة',
    [HR_REQUEST_TYPE.mission]: 'مأمورية',
    [HR_REQUEST_TYPE.overtime]: 'عمل إضافي',
    [HR_REQUEST_TYPE.permission]: 'استئذان',
    [HR_REQUEST_TYPE.attendanceAdjustment]: 'تسوية حضور',
    [HR_REQUEST_TYPE.allowance]: 'بدل',
    [HR_REQUEST_TYPE.certificate]: 'شهادة',
    [HR_REQUEST_TYPE.shiftChange]: 'تغيير وردية',
  };
  const en: Record<HrRequestType, string> = {
    [HR_REQUEST_TYPE.loan]: 'Loan',
    [HR_REQUEST_TYPE.mission]: 'Mission',
    [HR_REQUEST_TYPE.overtime]: 'Overtime',
    [HR_REQUEST_TYPE.permission]: 'Permission',
    [HR_REQUEST_TYPE.attendanceAdjustment]: 'Attendance adjustment',
    [HR_REQUEST_TYPE.allowance]: 'Allowance',
    [HR_REQUEST_TYPE.certificate]: 'Certificate',
    [HR_REQUEST_TYPE.shiftChange]: 'Shift change',
  };
  return lang === 'en' ? en[type] : ar[type];
}

export function hrRequestStatusLabel(status: HrRequestStatus, lang: string): string {
  const ar: Record<HrRequestStatus, string> = {
    [HR_REQUEST_STATUS.draft]: 'مسودة',
    [HR_REQUEST_STATUS.pendingApproval]: 'بانتظار الموافقة',
    [HR_REQUEST_STATUS.approved]: 'تمت الموافقة',
    [HR_REQUEST_STATUS.rejected]: 'مرفوض',
    [HR_REQUEST_STATUS.cancelled]: 'ملغي',
    [HR_REQUEST_STATUS.closed]: 'مغلق',
  };
  const en: Record<HrRequestStatus, string> = {
    [HR_REQUEST_STATUS.draft]: 'Draft',
    [HR_REQUEST_STATUS.pendingApproval]: 'Pending approval',
    [HR_REQUEST_STATUS.approved]: 'Approved',
    [HR_REQUEST_STATUS.rejected]: 'Rejected',
    [HR_REQUEST_STATUS.cancelled]: 'Cancelled',
    [HR_REQUEST_STATUS.closed]: 'Closed',
  };
  return lang === 'en' ? en[status] : ar[status];
}

export function hrRequestTypeIcon(type: HrRequestType): string {
  switch (type) {
    case HR_REQUEST_TYPE.loan:
      return 'payments';
    case HR_REQUEST_TYPE.mission:
      return 'flight_takeoff';
    case HR_REQUEST_TYPE.overtime:
      return 'more_time';
    case HR_REQUEST_TYPE.permission:
      return 'logout';
    default:
      return 'description';
  }
}

export function hrRequestTypeCellClass(type: HrRequestType): string {
  switch (type) {
    case HR_REQUEST_TYPE.loan:
      return 'hr-type-cell hr-type-cell--loan';
    case HR_REQUEST_TYPE.mission:
      return 'hr-type-cell hr-type-cell--mission';
    case HR_REQUEST_TYPE.overtime:
      return 'hr-type-cell hr-type-cell--overtime';
    default:
      return 'hr-type-cell';
  }
}

export function hrRequestStatusBadgeClass(status: HrRequestStatus): string {
  if (status === HR_REQUEST_STATUS.approved) {
    return 'hr-status-chip hr-status-chip--approved';
  }
  if (status === HR_REQUEST_STATUS.rejected) {
    return 'hr-status-chip hr-status-chip--rejected';
  }
  if (status === HR_REQUEST_STATUS.cancelled || status === HR_REQUEST_STATUS.closed) {
    return 'hr-status-chip hr-status-chip--cancelled';
  }
  if (status === HR_REQUEST_STATUS.draft) {
    return 'hr-status-chip hr-status-chip--draft';
  }
  return 'hr-status-chip hr-status-chip--pending';
}

export function formatHrRequestDate(value: string | null | undefined, lang: string): string {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value.slice(0, 10);
  }
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ar-EG', { dateStyle: 'medium' }).format(date);
}

export function resolveHrRequestError(err: unknown, i18n: I18nService): string {
  const e = err as { message?: string; errors?: string[] | null };
  return e?.message || e?.errors?.[0] || (i18n.lang() === 'en' ? 'Could not complete request.' : 'تعذر تنفيذ الطلب.');
}
