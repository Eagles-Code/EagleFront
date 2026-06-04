import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import type { AttendanceListItemDto, AttendanceStatus } from '../../core/models/attendance.model';
import {
  ATTENDANCE_ABSENT,
  ATTENDANCE_EXCUSED,
  ATTENDANCE_HOLIDAY,
  ATTENDANCE_LATE,
  ATTENDANCE_PRESENT,
  ATTENDANCE_REMOTE,
} from '../../core/models/attendance.model';

function translateAttendanceApiError(
  err: unknown,
  i18n: I18nService,
  namespace: 'attendanceForm' | 'attendanceManagement' | 'attendanceReports',
): string | null {
  const codes: string[] = [];
  if (err instanceof ApiBusinessError) {
    codes.push(...(err.errors ?? []), err.message);
  } else if (err instanceof HttpErrorResponse && err.error && typeof err.error === 'object') {
    const body = err.error as { errors?: unknown; Errors?: unknown; message?: unknown; Message?: unknown };
    const errors = body.errors ?? body.Errors;
    if (Array.isArray(errors)) {
      codes.push(...errors.map((x) => String(x)));
    }
    if (typeof body.message === 'string') {
      codes.push(body.message);
    }
    if (typeof body.Message === 'string') {
      codes.push(body.Message);
    }
  }

  for (const code of codes.map((x) => x.trim()).filter(Boolean)) {
    const key = `${namespace}.apiErrors.${code.replace(/\./g, '_')}`;
    const translated = i18n.translate(key);
    if (translated !== key) {
      return translated;
    }
  }
  return null;
}

export function resolveAttendanceListError(err: unknown, i18n: I18nService): string {
  const translated = translateAttendanceApiError(err, i18n, 'attendanceManagement');
  if (translated) {
    return translated;
  }
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('attendanceManagement.errorForbidden');
    }
    if (err.status === 404) {
      return i18n.translate('attendanceManagement.errorBranchNotFound');
    }
    if (err.status === 0) {
      return i18n.translate('attendanceManagement.errorNetwork');
    }
  }
  return i18n.translate('attendanceManagement.errorGeneric');
}

/** Pick default branch when API requires BranchPublicId (no "all branches" list). */
export function pickDefaultBranchPublicId(branches: readonly { publicId: string }[]): string {
  return branches[0]?.publicId?.trim() ?? '';
}

export function resolveAttendanceFormError(err: unknown, i18n: I18nService): string {
  const translated = translateAttendanceApiError(err, i18n, 'attendanceForm');
  if (translated) {
    return translated;
  }
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('attendanceForm.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('attendanceForm.errorNetwork');
    }
  }
  return i18n.translate('attendanceForm.errorGeneric');
}

export function resolveAttendanceReportsError(err: unknown, i18n: I18nService): string {
  const translated = translateAttendanceApiError(err, i18n, 'attendanceReports');
  if (translated) {
    return translated;
  }
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('attendanceReports.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('attendanceReports.errorNetwork');
    }
  }
  return i18n.translate('attendanceReports.errorGeneric');
}

export function attendanceStatusLabelKey(status: AttendanceStatus): string {
  switch (status) {
    case ATTENDANCE_ABSENT:
      return 'attendanceManagement.statusAbsent';
    case ATTENDANCE_LATE:
      return 'attendanceManagement.statusLate';
    case ATTENDANCE_EXCUSED:
      return 'attendanceManagement.statusExcused';
    case ATTENDANCE_REMOTE:
      return 'attendanceManagement.statusRemote';
    case ATTENDANCE_HOLIDAY:
      return 'attendanceManagement.statusHoliday';
    default:
      return 'attendanceManagement.statusPresent';
  }
}

export function attendanceStatusBadgeClass(status: AttendanceStatus): string {
  switch (status) {
    case ATTENDANCE_ABSENT:
      return 'am-badge am-badge--absent';
    case ATTENDANCE_LATE:
      return 'am-badge am-badge--late';
    case ATTENDANCE_EXCUSED:
      return 'am-badge am-badge--excused';
    case ATTENDANCE_REMOTE:
      return 'am-badge am-badge--remote';
    case ATTENDANCE_HOLIDAY:
      return 'am-badge am-badge--holiday';
    default:
      return 'am-badge am-badge--present';
  }
}

export function attendanceEmployeeName(
  row: AttendanceListItemDto,
  lang: string,
  fallbackName?: string,
): string {
  const ar = `${row.firstNameAr ?? ''} ${row.lastNameAr ?? ''}`.trim();
  const en = `${row.firstNameEn ?? ''} ${row.lastNameEn ?? ''}`.trim();
  if (lang === 'en') {
    return en || ar || fallbackName || '—';
  }
  return ar || en || fallbackName || '—';
}

export function attendanceInitials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || '?';
}

export function formatAttendanceDate(iso: string, lang: string): string {
  if (!iso) {
    return '—';
  }
  try {
    const d = new Date(iso + (iso.includes('T') ? '' : 'T00:00:00'));
    return d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-SA', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return iso;
  }
}

/** Parse API date-time for display/edit (wall-clock when unspecified; local when Z/offset). */
export function parseAttendanceDateTime(
  iso: string | null | undefined,
): { date: string; hours: string; minutes: string } | null {
  if (!iso?.trim()) {
    return null;
  }
  const trimmed = iso.trim();
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    const d = new Date(trimmed);
    if (Number.isNaN(d.getTime())) {
      return null;
    }
    return {
      date: toDateInputValue(d),
      hours: String(d.getHours()).padStart(2, '0'),
      minutes: String(d.getMinutes()).padStart(2, '0'),
    };
  }
  const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) {
    return null;
  }
  return {
    date: `${m[1]}-${m[2]}-${m[3]}`,
    hours: m[4],
    minutes: m[5],
  };
}

export function formatAttendanceTime(iso: string | null | undefined, lang: string): string {
  const parts = parseAttendanceDateTime(iso);
  if (!parts) {
    return '—';
  }
  try {
    const d = new Date(
      Number(parts.date.slice(0, 4)),
      Number(parts.date.slice(5, 7)) - 1,
      Number(parts.date.slice(8, 10)),
      Number(parts.hours),
      Number(parts.minutes),
    );
    return d.toLocaleTimeString(lang === 'en' ? 'en-GB' : 'ar-SA', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function defaultAttendanceDateRange(): { from: string; to: string } {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return { from: toDateInputValue(from), to: toDateInputValue(to) };
}

/** Daily attendance log: include past month + rest of current month and next (planned leave/holiday). */
export function defaultAttendanceListDateRange(): { from: string; to: string } {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 2, 0);
  return { from: toDateInputValue(from), to: toDateInputValue(to) };
}

export function isDateRangeValid(from: string, to: string): boolean {
  const f = from.trim();
  const t = to.trim();
  if (!f || !t) {
    return true;
  }
  return f <= t;
}

export function toDatetimeLocalValue(iso: string | null | undefined): string {
  const parts = parseAttendanceDateTime(iso);
  if (!parts) {
    return '';
  }
  return `${parts.date}T${parts.hours}:${parts.minutes}`;
}

/**
 * Maps datetime-local input to API value without UTC shift (keeps wall-clock time).
 * Avoids `toISOString()` which turns 09:00 local into 06:00Z in UTC+3.
 */
export function datetimeLocalToApiDateTime(value: string): string | null {
  const v = value?.trim();
  if (!v) {
    return null;
  }
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) {
    return null;
  }
  const sec = m[6] ?? '00';
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${sec}`;
}

/** @deprecated Use {@link datetimeLocalToApiDateTime} for attendance clock times. */
export function datetimeLocalToIso(value: string): string | null {
  return datetimeLocalToApiDateTime(value);
}

export function monthRangeFromInput(monthValue: string): { from: string; to: string } {
  if (!monthValue || monthValue.length < 7) {
    return defaultAttendanceDateRange();
  }
  const [y, m] = monthValue.split('-').map(Number);
  const from = new Date(y, m - 1, 1);
  const to = new Date(y, m, 0);
  return { from: toDateInputValue(from), to: toDateInputValue(to) };
}
