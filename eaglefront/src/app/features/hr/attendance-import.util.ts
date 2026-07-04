import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import type {
  AttendanceImportDocumentStatus,
  AttendanceImportLineStatus,
  AttendanceImportSource,
} from '../../core/models/attendance-import.model';
import {
  IMPORT_SOURCE_EXCEL,
  IMPORT_SOURCE_ZKT,
  IMPORT_STATUS_CANCELLED,
  IMPORT_STATUS_DRAFT,
  IMPORT_STATUS_POSTED,
  LINE_CONFLICT,
  LINE_MATCHED,
  LINE_SKIPPED,
  LINE_UNKNOWN,
} from '../../core/models/attendance-import.model';
import { parseImportSummary } from '../../core/hr/attendance-import-dto-normalize';

export function resolveAttendanceImportError(err: unknown, i18n: I18nService): string {
  const codes: string[] = [];
  if (err instanceof ApiBusinessError) {
    if (err.code?.trim()) {
      codes.push(err.code.trim());
    }
    codes.push(...(err.errors ?? []), err.message);
  } else if (err instanceof HttpErrorResponse && err.error && typeof err.error === 'object') {
    const body = err.error as {
      code?: unknown;
      Code?: unknown;
      errors?: unknown;
      Errors?: unknown;
      message?: unknown;
      Message?: unknown;
    };
    for (const c of [body.code, body.Code]) {
      if (typeof c === 'string' && c.trim()) {
        codes.push(c.trim());
      }
    }
    const errors = body.errors ?? body.Errors;
    if (Array.isArray(errors)) {
      codes.push(...errors.map((x) => String(x)));
    }
    for (const m of [body.message, body.Message]) {
      if (typeof m === 'string' && m.trim()) {
        codes.push(m.trim());
      }
    }
  }

  for (const code of codes.map((x) => x.trim()).filter(Boolean)) {
    const key = `attendanceImport.apiErrors.${code.replace(/\./g, '_')}`;
    const translated = i18n.translate(key);
    if (translated !== key) {
      return translated;
    }
  }

  if (err instanceof ApiBusinessError) {
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    return resolveApiError(err, i18n, { fallbackKey: 'attendanceImport.errorGeneric' });
  }
  return i18n.translate('attendanceImport.errorGeneric');
}

export function importStatusLabelKey(status: AttendanceImportDocumentStatus): string {
  switch (status) {
    case IMPORT_STATUS_DRAFT:
      return 'attendanceImport.statusDraft';
    case IMPORT_STATUS_POSTED:
      return 'attendanceImport.statusPosted';
    case IMPORT_STATUS_CANCELLED:
      return 'attendanceImport.statusCancelled';
    default:
      return 'attendanceImport.statusDraft';
  }
}

export function importStatusBadgeClass(status: AttendanceImportDocumentStatus): string {
  switch (status) {
    case IMPORT_STATUS_DRAFT:
      return 'am-badge am-badge--import-draft';
    case IMPORT_STATUS_POSTED:
      return 'am-badge am-badge--import-posted';
    case IMPORT_STATUS_CANCELLED:
      return 'am-badge am-badge--import-cancelled';
    default:
      return 'am-badge';
  }
}

export function importSourceLabelKey(source: AttendanceImportSource): string {
  return source === IMPORT_SOURCE_ZKT
    ? 'attendanceImport.sourceZkt'
    : 'attendanceImport.sourceExcel';
}

export function lineStatusLabelKey(status: AttendanceImportLineStatus): string {
  switch (status) {
    case LINE_MATCHED:
      return 'attendanceImport.lineMatched';
    case LINE_UNKNOWN:
      return 'attendanceImport.lineUnknown';
    case LINE_CONFLICT:
      return 'attendanceImport.lineConflict';
    case LINE_SKIPPED:
      return 'attendanceImport.lineSkipped';
    default:
      return 'attendanceImport.lineMatched';
  }
}

export function lineStatusBadgeClass(status: AttendanceImportLineStatus): string {
  switch (status) {
    case LINE_MATCHED:
      return 'am-badge am-badge--line-ok';
    case LINE_UNKNOWN:
      return 'am-badge am-badge--line-warn';
    case LINE_CONFLICT:
      return 'am-badge am-badge--line-danger';
    case LINE_SKIPPED:
      return 'am-badge am-badge--line-muted';
    default:
      return 'am-badge';
  }
}

export function formatImportSummary(json: string | null, i18n: I18nService): string {
  const s = parseImportSummary(json);
  if (!s) {
    return '—';
  }
  return i18n.translate('attendanceImport.summaryShort', {
    matched: s.matched,
    unknown: s.unknown,
    conflict: s.conflict,
    total: s.totalLines,
  });
}
