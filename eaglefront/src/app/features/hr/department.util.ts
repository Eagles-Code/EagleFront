import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import { resolveApiError } from '../../core/api/resolve-api-error.util';

export function resolveDepartmentListError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('departmentManagement.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('departmentManagement.errorNetwork');
    }
  }
  return i18n.translate('departmentManagement.errorGeneric');
}

export function resolveDepartmentFormError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return resolveApiError(err, i18n);
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('departmentForm.errorForbidden');
    }
    if (err.status === 0) {
      return i18n.translate('departmentForm.errorNetwork');
    }
  }
  return i18n.translate('departmentForm.errorGeneric');
}
