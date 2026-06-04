import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../../core/errors/api-business.error';
import type { I18nService } from '../../../core/i18n/i18n.service';
import type { ApiResponse } from '../../../core/models/api-response.model';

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

function translateApiCode(i18n: I18nService, code: string): string | null {
  const key = `inventoryTransferForm.apiErrors.${code.replace(/\./g, '_')}`;
  const translated = i18n.translate(key);
  return translated !== key ? translated : null;
}

function validationMessagesFromBusinessError(err: ApiBusinessError): string | null {
  const ve = err.validationErrors;
  if (!ve) {
    return null;
  }
  const msgs = Object.values(ve).flatMap((arr) => arr.map((x) => x.message).filter(Boolean));
  return msgs.length ? msgs.join(' · ') : null;
}

function resolveCodeFromMessage(message: string): string | null {
  const trimmed = message.trim();
  if (/^[A-Za-z][\w.]*$/.test(trimmed) && trimmed.includes('.')) {
    return trimmed;
  }
  return null;
}

export function resolveInventoryTransferError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    const fromValidation = validationMessagesFromBusinessError(err);
    if (fromValidation) {
      return fromValidation;
    }
    if (err.errors?.length) {
      for (const raw of err.errors) {
        const code = resolveCodeFromMessage(String(raw));
        if (code) {
          const translated = translateApiCode(i18n, code);
          if (translated) {
            return translated;
          }
        }
      }
      return err.errors.join(' · ');
    }
    const code = resolveCodeFromMessage(err.message);
    if (code) {
      const translated = translateApiCode(i18n, code);
      if (translated) {
        return translated;
      }
    }
    if (err.message?.trim()) {
      return err.message;
    }
    return i18n.translate('inventoryTransferForm.postRejected');
  }

  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('inventoryTransferForm.noPermission');
    }
    const code = apiErrorCodeFromBody(err.error);
    if (code) {
      const translated = translateApiCode(i18n, code);
      if (translated) {
        return translated;
      }
    }
    const body = err.error;
    if (body && typeof body === 'object') {
      const o = body as ApiResponse<unknown> & { Message?: string; Errors?: string[] | null };
      const msg = o.message ?? o.Message;
      if (typeof msg === 'string' && msg.trim()) {
        const fromMsg = translateApiCode(i18n, msg.trim());
        if (fromMsg) {
          return fromMsg;
        }
      }
      const errs = o.errors ?? o.Errors;
      if (Array.isArray(errs)) {
        for (const raw of errs) {
          const translated = translateApiCode(i18n, String(raw).trim());
          if (translated) {
            return translated;
          }
        }
      }
    }
    if (err.status === 400) {
      return i18n.translate('inventoryTransferForm.postRejected');
    }
    return i18n.translate('login.errors.network');
  }

  if (err instanceof Error && err.message.trim()) {
    const translated = translateApiCode(i18n, err.message.trim());
    if (translated) {
      return translated;
    }
    return err.message;
  }

  return i18n.translate('login.errors.generic');
}
