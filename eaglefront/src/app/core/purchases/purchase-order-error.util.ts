import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../errors/api-business.error';
import type { I18nService } from '../i18n/i18n.service';
import type { ApiResponse } from '../models/api-response.model';
import { resolveApiError } from '../api/resolve-api-error.util';

const PURCHASE_ORDER_ERROR_KEYS: Record<string, string> = {
  'PurchaseOrder.NotFound': 'purchaseOrderErrors.notFound',
  'PurchaseOrder.InvalidStatus': 'purchaseOrderErrors.invalidStatus',
  'PurchaseOrder.SupplierRequired': 'purchaseOrderErrors.supplierRequired',
  'PurchaseOrder.PurchaseRequestRequired': 'purchaseOrderErrors.purchaseRequestRequired',
  'PurchaseOrder.PurchaseRequestInvalid': 'purchaseOrderErrors.purchaseRequestInvalid',
  'PurchaseOrder.AttachmentNotFound': 'purchaseOrderErrors.attachmentNotFound',
  'PurchaseInvoice.AmountMismatch': 'purchaseOrderErrors.amountMismatch',
  'PurchaseInvoice.BranchWarehouseMismatch': 'purchaseOrderErrors.branchWarehouseMismatch',
  'PurchaseInvoice.SupplierInvalid': 'purchaseOrderErrors.supplierInvalid',
  'Inventory.ConcurrencyConflict': 'purchaseOrderErrors.concurrencyConflict',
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

function translatePurchaseOrderCode(i18n: I18nService, code: string): string | null {
  const key = PURCHASE_ORDER_ERROR_KEYS[code];
  if (!key) {
    return null;
  }
  const translated = i18n.translate(key);
  return translated !== key ? translated : null;
}

export function resolvePurchaseOrderError(err: unknown, i18n: I18nService, fallbackKey: string): string {
  if (err instanceof ApiBusinessError) {
    if (err.errors?.length) {
      for (const raw of err.errors) {
        const translated = translatePurchaseOrderCode(i18n, String(raw).trim());
        if (translated) {
          return translated;
        }
      }
    }
    const fromCode = translatePurchaseOrderCode(i18n, err.message.trim());
    if (fromCode) {
      return fromCode;
    }
  }

  if (err instanceof HttpErrorResponse) {
    const code = apiErrorCodeFromBody(err.error);
    if (code) {
      const translated = translatePurchaseOrderCode(i18n, code);
      if (translated) {
        return translated;
      }
    }
  }

  return resolveApiError(err, i18n, { fallbackKey });
}
