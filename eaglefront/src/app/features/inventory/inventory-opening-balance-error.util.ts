import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../../core/errors/api-business.error';
import type { I18nService } from '../../core/i18n/i18n.service';
import type { OpeningBalancePreflightIssueCode } from '../../core/inventory/inventory-opening-balance-preflight.service';
import type { ApiResponse } from '../../core/models/api-response.model';

const PREFLIGHT_MESSAGE_KEYS: Record<OpeningBalancePreflightIssueCode, string> = {
  notTracked: 'inventoryOpeningBalance.errorNotTracked',
  noInventoryAccount: 'inventoryOpeningBalance.errorNoInventoryAccount',
  noCounterpartAccount: 'inventoryOpeningBalance.errorNoCounterpartAccount',
  warehouseNotLinked: 'inventoryOpeningBalance.errorNotLinkedWarehouse',
  duplicateBalance: 'inventoryOpeningBalance.errorDuplicateOpeningBalance',
  stockExists: 'inventoryOpeningBalance.errorStockExists',
};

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
    if (first && !/^[A-Za-z][\w.]*$/.test(first)) {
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

/** ISO midnight UTC for `YYYY-MM-DD` from date input (matches API examples). */
export function movementDateIsoFromDateOnly(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) {
    return new Date(dateStr).toISOString();
  }
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  return new Date(Date.UTC(y, mo, d, 0, 0, 0, 0)).toISOString();
}

export function preflightIssueMessage(
  code: OpeningBalancePreflightIssueCode,
  i18n: I18nService,
): string {
  return i18n.translate(PREFLIGHT_MESSAGE_KEYS[code]);
}

export function resolveInventoryOpeningBalanceError(err: unknown, i18n: I18nService): string {
  if (err instanceof ApiBusinessError) {
    const fromValidation = validationMessagesFromBusinessError(err);
    if (fromValidation) {
      return fromValidation;
    }
    if (err.errors?.length) {
      return err.errors.join(' · ');
    }
    const code = err.message.includes('.') ? err.message : null;
    if (code) {
      const key = `inventoryOpeningBalance.apiErrors.${code.replace(/\./g, '_')}`;
      const translated = i18n.translate(key);
      if (translated !== key) {
        return translated;
      }
    }
    return err.message;
  }
  if (err instanceof HttpErrorResponse) {
    if (err.status === 403) {
      return i18n.translate('inventoryOpeningBalance.errorForbidden');
    }
    const code = apiErrorCodeFromBody(err.error);
    if (code) {
      const key = `inventoryOpeningBalance.apiErrors.${code.replace(/\./g, '_')}`;
      const translated = i18n.translate(key);
      if (translated !== key) {
        return translated;
      }
    }
    const fromBody = apiErrorMessageFromBody(err.error);
    if (fromBody) {
      return fromBody;
    }
    if (err.status === 400) {
      return i18n.translate('inventoryOpeningBalance.errorSaveRejected');
    }
    return i18n.translate('login.errors.network');
  }
  return i18n.translate('login.errors.generic');
}
