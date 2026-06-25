import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../errors/api-business.error';
import type { I18nService } from '../i18n/i18n.service';
import type { ApiResponse } from '../models/api-response.model';
import {
  looksLikeApiErrorCode,
  translateFirstApiErrorCode,
} from './translate-api-error-code.util';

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

function validationMessagesFromBusinessError(err: ApiBusinessError): string | null {
  const ve = err.validationErrors;
  if (!ve) {
    return null;
  }
  const msgs = Object.values(ve).flatMap((arr) => arr.map((x) => x.message).filter(Boolean));
  return msgs.length ? msgs.join(' · ') : null;
}

/** Prefer API message/body over generic network text for failed HTTP calls. */
export function resolveApiError(
  err: unknown,
  i18n: I18nService,
  options?: { forbiddenKey?: string; fallbackKey?: string },
): string {
  const forbiddenKey = options?.forbiddenKey;
  const fallbackKey = options?.fallbackKey ?? 'login.errors.generic';

  if (err instanceof ApiBusinessError) {
    const fromValidation = validationMessagesFromBusinessError(err);
    if (fromValidation) {
      return fromValidation;
    }
    const fromCode = translateFirstApiErrorCode(i18n, err, {
      keyPrefixes: ['treasuryErrors', 'journalEntryShared.errors', 'apiErrors'],
    });
    if (fromCode) {
      return fromCode;
    }
    if (err.errors?.length) {
      const human = err.errors
        .map((x) => String(x).trim())
        .filter((x) => x && !looksLikeApiErrorCode(x));
      if (human.length) {
        return human.join(' · ');
      }
    }
    if (err.message?.trim() && !looksLikeApiErrorCode(err.message)) {
      return err.message;
    }
    return i18n.translate(fallbackKey);
  }

  if (err instanceof HttpErrorResponse) {
    if (err.status === 403 && forbiddenKey) {
      const translated = i18n.translate(forbiddenKey);
      if (translated !== forbiddenKey) {
        return translated;
      }
    }
    const fromCode = translateFirstApiErrorCode(i18n, err, {
      keyPrefixes: ['treasuryErrors', 'journalEntryShared.errors', 'apiErrors'],
    });
    if (fromCode) {
      return fromCode;
    }
    const fromBody = apiErrorMessageFromBody(err.error);
    if (fromBody && !looksLikeApiErrorCode(fromBody)) {
      return fromBody;
    }
    if (err.status === 0) {
      return i18n.translate('login.errors.network');
    }
    return i18n.translate(fallbackKey);
  }

  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }

  return i18n.translate(fallbackKey);
}
