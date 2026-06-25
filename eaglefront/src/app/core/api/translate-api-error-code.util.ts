import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../errors/api-business.error';
import type { I18nService } from '../i18n/i18n.service';
import type { ApiResponse } from '../models/api-response.model';

/** `Treasury.InsufficientCash` → `Treasury_InsufficientCash` */
export function apiErrorCodeToSuffix(code: string): string {
  return code.trim().replace(/\./g, '_');
}

export function looksLikeApiErrorCode(value: string): boolean {
  const t = value.trim();
  return /^[A-Za-z][\w]*(\.[A-Za-z][\w]*)+$/.test(t);
}

export function apiErrorCodeFromBody(body: unknown): string | null {
  if (!body || typeof body !== 'object') {
    return null;
  }
  const o = body as ApiResponse<unknown> & { Code?: string | null; Message?: string };
  const code = o.code ?? o.Code;
  if (typeof code === 'string' && code.trim()) {
    return code.trim();
  }
  const msg = o.message ?? o.Message;
  if (typeof msg === 'string' && looksLikeApiErrorCode(msg)) {
    return msg.trim();
  }
  const errs = (o as { errors?: unknown; Errors?: unknown }).errors ?? (o as { Errors?: unknown }).Errors;
  if (Array.isArray(errs)) {
    const match = errs
      .map((x) => String(x).trim())
      .find((x) => looksLikeApiErrorCode(x));
    if (match) {
      return match;
    }
  }
  return null;
}

export function collectApiErrorCodes(err: unknown): string[] {
  const codes = new Set<string>();

  const add = (raw: string | null | undefined): void => {
    const t = raw?.trim();
    if (!t) {
      return;
    }
    if (looksLikeApiErrorCode(t)) {
      codes.add(t);
    }
  };

  if (err instanceof ApiBusinessError) {
    add(err.code);
    for (const item of err.errors ?? []) {
      add(String(item));
    }
    add(err.message);
  }

  if (err instanceof HttpErrorResponse) {
    add(apiErrorCodeFromBody(err.error));
    if (err.error && typeof err.error === 'object') {
      const o = err.error as ApiResponse<unknown> & { Message?: string };
      const msg = o.message ?? o.Message;
      add(typeof msg === 'string' ? msg : null);
      const errs = (o as { errors?: unknown; Errors?: unknown }).errors ?? (o as { Errors?: unknown }).Errors;
      if (Array.isArray(errs)) {
        for (const item of errs) {
          add(String(item));
        }
      }
    }
  }

  return [...codes];
}

/**
 * Tries i18n keys such as `purchaseInvoiceErrors.insufficientCash` (explicit map)
 * or `journalEntryShared.errors.Treasury_InsufficientCash` (prefix + dotted code).
 */
export function translateApiErrorCode(
  i18n: I18nService,
  code: string,
  options: {
    explicitKeys?: Record<string, string>;
    keyPrefixes?: string[];
    params?: Record<string, string | number>;
  } = {},
): string | null {
  const normalized = code.trim();
  if (!normalized) {
    return null;
  }

  const explicit = options.explicitKeys?.[normalized];
  if (explicit) {
    const translated = i18n.translate(explicit, options.params);
    if (translated !== explicit) {
      return translated;
    }
  }

  for (const prefix of options.keyPrefixes ?? []) {
    const key = `${prefix}.${apiErrorCodeToSuffix(normalized)}`;
    const translated = i18n.translate(key);
    if (translated !== key) {
      return translated;
    }
  }

  return null;
}

export function translateFirstApiErrorCode(
  i18n: I18nService,
  err: unknown,
  options: {
    explicitKeys?: Record<string, string>;
    keyPrefixes?: string[];
    params?: Record<string, string | number>;
  } = {},
): string | null {
  for (const code of collectApiErrorCodes(err)) {
    const translated = translateApiErrorCode(i18n, code, options);
    if (translated) {
      return translated;
    }
  }
  return null;
}
