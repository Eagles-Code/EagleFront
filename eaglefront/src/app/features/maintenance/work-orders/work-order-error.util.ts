import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import type { I18nService } from '../../../core/i18n/i18n.service';
import type { ApiResponse } from '../../../core/models/api-response.model';
import { resolveApiError } from '../../../core/api/resolve-api-error.util';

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

function translateMaintenanceWorkOrderApiCode(i18n: I18nService, code: string): string | null {
  const key = `maintenanceWorkOrderErrors.${code.replace(/\./g, '_')}`;
  const translated = i18n.translate(key);
  return translated !== key ? translated : null;
}

export function resolveMaintenanceWorkOrderError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    if (err.errors?.length) {
      for (const raw of err.errors) {
        const translated = translateMaintenanceWorkOrderApiCode(i18n, String(raw).trim());
        if (translated) {
          return translated;
        }
      }
    }
    const fromCode = translateMaintenanceWorkOrderApiCode(i18n, err.message.trim());
    if (fromCode) {
      return fromCode;
    }
  }

  if (err instanceof HttpErrorResponse) {
    const code = apiErrorCodeFromBody(err.error);
    if (code) {
      const translated = translateMaintenanceWorkOrderApiCode(i18n, code);
      if (translated) {
        return translated;
      }
    }
  }

  return resolveApiError(err, i18n, {
    forbiddenKey: 'maintenanceWorkOrderManagement.errorForbidden',
    fallbackKey: 'maintenanceWorkOrderManagement.errorGeneric',
  });
}
