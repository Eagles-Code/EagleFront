import { HttpErrorResponse } from '@angular/common/http';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';

export function resolveLeaveTypeListError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('leaveTypeManagement.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('leaveTypeManagement.errorNetwork');
    }
  }
  return i18n.translate('leaveTypeManagement.errorGeneric');
}

export function resolveLeaveTypeFormError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('leaveTypeForm.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('leaveTypeForm.errorNetwork');
    }
  }
  return i18n.translate('leaveTypeForm.errorGeneric');
}
