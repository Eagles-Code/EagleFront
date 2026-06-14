import { HttpErrorResponse } from '@angular/common/http';
import { ApiBusinessError } from '../errors/api-business.error';
import type { I18nService } from '../i18n/i18n.service';
import type { ApiResponse } from '../models/api-response.model';
import { resolveApiError } from '../api/resolve-api-error.util';

const PURCHASE_INVOICE_ERROR_KEYS: Record<string, string> = {
  'PurchaseInvoice.NotFound': 'purchaseInvoiceErrors.notFound',
  'PurchaseInvoice.InvalidStatus': 'purchaseInvoiceErrors.invalidStatus',
  'PurchaseInvoice.NoLines': 'purchaseInvoiceErrors.noLines',
  'PurchaseInvoice.SupplierInvalid': 'purchaseInvoiceErrors.supplierInvalid',
  'PurchaseInvoice.BranchWarehouseMismatch': 'purchaseInvoiceErrors.branchWarehouseMismatch',
  'PurchaseInvoice.TaxAccountRequired': 'purchaseInvoiceErrors.taxAccountRequired',
  'PurchaseInvoice.AmountMismatch': 'purchaseInvoiceErrors.amountMismatch',
  'PurchaseInvoice.CashTermsInvalid': 'purchaseInvoiceErrors.cashTermsInvalid',
  'PurchaseInvoice.CreditDueDateRequired': 'purchaseInvoiceErrors.creditDueDateRequired',
  'PurchaseInvoice.AccountMissing': 'purchaseInvoiceErrors.accountMissing',
  'PurchaseInvoice.PartnerPayableMissing': 'purchaseInvoiceErrors.partnerPayableMissing',
  'PurchaseInvoice.SafeMissing': 'purchaseInvoiceErrors.safeMissing',
  'PurchaseInvoice.SafeCurrencyMismatch': 'purchaseInvoiceErrors.safeCurrencyMismatch',
  'PurchaseInvoice.SafeAccountMissing': 'purchaseInvoiceErrors.safeAccountMissing',
  'PurchaseInvoice.JournalUnbalanced': 'purchaseInvoiceErrors.journalUnbalanced',
  'PurchaseInvoice.PostingDayClosed': 'purchaseInvoiceErrors.postingDayClosed',
  'Inventory.ConcurrencyConflict': 'purchaseInvoiceErrors.concurrencyConflict',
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

function translatePurchaseInvoiceCode(i18n: I18nService, code: string): string | null {
  const key = PURCHASE_INVOICE_ERROR_KEYS[code];
  if (!key) {
    return null;
  }
  const translated = i18n.translate(key);
  return translated !== key ? translated : null;
}

export function resolvePurchaseInvoiceError(err: unknown, i18n: I18nService, fallbackKey: string): string {
  if (err instanceof ApiBusinessError) {
    if (err.errors?.length) {
      for (const raw of err.errors) {
        const translated = translatePurchaseInvoiceCode(i18n, String(raw).trim());
        if (translated) {
          return translated;
        }
      }
    }
    const fromCode = translatePurchaseInvoiceCode(i18n, err.message.trim());
    if (fromCode) {
      return fromCode;
    }
  }

  if (err instanceof HttpErrorResponse) {
    const code = apiErrorCodeFromBody(err.error);
    if (code) {
      const translated = translatePurchaseInvoiceCode(i18n, code);
      if (translated) {
        return translated;
      }
    }
  }

  return resolveApiError(err, i18n, { fallbackKey });
}
