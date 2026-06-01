import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import type { ApiResponse } from '../../core/models/api-response.model';

function apiErrorCodeFromBody(body: unknown): string | null {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const o = body as ApiResponse<unknown> & { Code?: string | null };
  const code = o.code ?? o.Code;
  if (typeof code === 'string' && code.trim()) {
    return code.trim();
  }
  const errs = (o as { errors?: unknown; Errors?: unknown }).errors ?? (o as { Errors?: unknown }).Errors;
  if (Array.isArray(errs)) {
    const match = errs
      .map((x) => String(x).trim())
      .find((x) => /^[A-Za-z][\w.]*$/.test(x) && x.includes('.'));
    if (match) {
      return match;
    }
  }
  return null;
}

function apiErrorMessageFromBody(body: unknown): string | null {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const o = body as ApiResponse<unknown> & { Message?: string; Errors?: string[] | null };
  const errs = o.errors ?? o.Errors;
  if (Array.isArray(errs)) {
    const first = errs.map((x) => String(x).trim()).find(Boolean);
    if (first) {
      return first;
    }
  }
  const msg = o.message ?? o.Message;
  return typeof msg === 'string' && msg.trim() ? msg.trim() : null;
}

export function resolveExpenseCategoryFormError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    const ve = err.validationErrors;
    if (ve) {
      const msgs = Object.values(ve).flatMap((arr) => arr.map((x) => x.message));
      if (msgs.length) {
        return msgs.join(' ');
      }
    }
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('expenseCategoryForm.errorForbidden');
    }
    const code = apiErrorCodeFromBody(err.error);
    if (code) {
      const key = `expenseCategoryForm.apiErrors.${code.replace(/\./g, '_')}`;
      const translated = i18n.translate(key);
      if (translated !== key) {
        return translated;
      }
    }
    const fromBody = apiErrorMessageFromBody(err.error);
    if (fromBody) {
      return fromBody;
    }
    if (err.status === 404) {
      return i18n.translate('expenseCategoryForm.errorNotFound');
    }
    return i18n.translate('login.errors.network');
  }
  return i18n.translate('login.errors.generic');
}

export function resolveExpenseCategoryListError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('expenseCategoryManagement.errorForbidden');
    }
    return i18n.translate('login.errors.network');
  }
  return i18n.translate('login.errors.generic');
}
