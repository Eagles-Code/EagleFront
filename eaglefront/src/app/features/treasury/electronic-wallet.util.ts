import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';

export function resolveElectronicWalletFormError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('electronicWalletForm.errorForbidden');
    }
    return i18n.translate('login.errors.network');
  }
  return i18n.translate('login.errors.generic');
}

export function resolveElectronicWalletListError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('electronicWalletManagement.errorForbidden');
    }
    return i18n.translate('login.errors.network');
  }
  return i18n.translate('login.errors.generic');
}
