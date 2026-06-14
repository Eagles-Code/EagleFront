import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../errors/api-business.error';
import type { I18nService } from '../i18n/i18n.service';
import type { ApiResponse } from '../models/api-response.model';
import { resolveApiError } from '../api/resolve-api-error.util';

const PURCHASE_REQUEST_ERROR_KEYS: Record<string, string> = {
  'PurchaseRequest.NotFound': 'purchaseRequestErrors.notFound',
  'PurchaseRequest.InvalidStatus': 'purchaseRequestErrors.invalidStatus',
  'PurchaseRequest.SupplierRequiredForConvert': 'purchaseRequestErrors.supplierRequired',
  'PurchaseRequest.AlreadyConverted': 'purchaseRequestErrors.alreadyConverted',
  'PurchaseRequest.BudgetExceeded': 'purchaseRequestErrors.budgetExceeded',
  'PurchaseRequest.AttachmentNotFound': 'purchaseRequestErrors.attachmentNotFound',
  'PurchaseRequest.CostCenterNotFound': 'purchaseRequestErrors.costCenterNotFound',
  'PurchaseInvoice.AmountMismatch': 'purchaseRequestErrors.amountMismatch',
  'PurchaseInvoice.BranchWarehouseMismatch': 'purchaseRequestErrors.branchWarehouseMismatch',
  'PurchaseInvoice.SupplierInvalid': 'purchaseRequestErrors.supplierInvalid',
  'Inventory.ConcurrencyConflict': 'purchaseRequestErrors.concurrencyConflict',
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

function translatePurchaseRequestCode(i18n: I18nService, code: string): string | null {
  const key = PURCHASE_REQUEST_ERROR_KEYS[code];
  if (!key) {
    return null;
  }
  const translated = i18n.translate(key);
  return translated !== key ? translated : null;
}

export function resolvePurchaseRequestError(err: unknown, i18n: I18nService, fallbackKey: string): string {
  if (err instanceof ApiBusinessError) {
    if (err.errors?.length) {
      for (const raw of err.errors) {
        const translated = translatePurchaseRequestCode(i18n, String(raw).trim());
        if (translated) {
          return translated;
        }
      }
    }
    const fromCode = translatePurchaseRequestCode(i18n, err.message.trim());
    if (fromCode) {
      return fromCode;
    }
  }

  if (err instanceof HttpErrorResponse) {
    const code = apiErrorCodeFromBody(err.error);
    if (code) {
      const translated = translatePurchaseRequestCode(i18n, code);
      if (translated) {
        return translated;
      }
    }
  }

  return resolveApiError(err, i18n, { fallbackKey });
}
