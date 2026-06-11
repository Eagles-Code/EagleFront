import { HttpErrorResponse } from '@angular/common/http';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import type { PublicHolidayListItemDto } from '../../core/models/public-holiday.model';

export function formatPublicHolidayDate(value: string | null | undefined, lang: string): string {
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

export function publicHolidayPeriodLabel(row: PublicHolidayListItemDto, lang: string): string {
  const from = formatPublicHolidayDate(row.fromDate, lang);
  const to = formatPublicHolidayDate(row.toDate, lang);
  return from === to ? from : `${from} – ${to}`;
}

export function publicHolidayScopeLabel(row: PublicHolidayListItemDto, i18n: I18nService): string {
  if (row.scopeLabel === 'company' || !row.branchPublicId) {
    return i18n.translate('publicHolidayManagement.scopeCompany');
  }
  const name =
    i18n.lang() === 'en'
      ? row.branchNameEn || row.branchNameAr || ''
      : row.branchNameAr || row.branchNameEn || '';
  return name || i18n.translate('publicHolidayManagement.scopeBranch');
}

export function publicHolidayDisplayName(row: PublicHolidayListItemDto, lang: string): string {
  return lang === 'en' ? row.nameEn || row.nameAr : row.nameAr || row.nameEn;
}

export function resolvePublicHolidayListError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('publicHolidayManagement.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('publicHolidayManagement.errorNetwork');
    }
  }
  return i18n.translate('publicHolidayManagement.errorGeneric');
}

export function resolvePublicHolidayFormError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('publicHolidayForm.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('publicHolidayForm.errorNetwork');
    }
  }
  return i18n.translate('publicHolidayForm.errorGeneric');
}

export function resolvePublicHolidayDetailsError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('publicHolidayDetails.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('publicHolidayDetails.errorNetwork');
    }
  }
  return i18n.translate('publicHolidayDetails.errorGeneric');
}
