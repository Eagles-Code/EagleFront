import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';

export function formatReportError(i18n: I18nService, err: unknown): string {
  if (err instanceof ApiBusinessError) {
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('reportsCommon.errorForbidden');
    }
    return i18n.translate('reportsCommon.errorNetwork');
  }
  return i18n.translate('reportsCommon.errorGeneric');
}
