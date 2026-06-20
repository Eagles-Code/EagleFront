import type { I18nService } from '../i18n/i18n.service';
import { resolveApiError } from '../api/resolve-api-error.util';
import {
  collectApiErrorCodes,
  translateFirstApiErrorCode,
} from '../api/translate-api-error-code.util';

const PURCHASE_RETURN_ERROR_KEYS: Record<string, string> = {
  'PurchaseReturn.NotFound': 'purchaseReturnErrors.notFound',
  'PurchaseReturn.InvalidStatus': 'purchaseReturnErrors.invalidStatus',
  'PurchaseReturn.NoLines': 'purchaseReturnErrors.noLines',
  'PurchaseReturn.SupplierInvalid': 'purchaseReturnErrors.supplierInvalid',
  'PurchaseReturn.BranchWarehouseMismatch': 'purchaseReturnErrors.branchWarehouseMismatch',
  'PurchaseReturn.AmountMismatch': 'purchaseReturnErrors.amountMismatch',
  'PurchaseReturn.CashTermsInvalid': 'purchaseReturnErrors.cashTermsInvalid',
  'PurchaseReturn.OriginalInvoiceRequired': 'purchaseReturnErrors.originalInvoiceRequired',
  'PurchaseReturn.InvoiceSupplierMismatch': 'purchaseReturnErrors.invoiceSupplierMismatch',
  'PurchaseReturn.AccountMissing': 'purchaseReturnErrors.accountMissing',
  'PurchaseReturn.PartnerPayableMissing': 'purchaseReturnErrors.partnerPayableMissing',
  'PurchaseReturn.SafeMissing': 'purchaseReturnErrors.safeMissing',
  'PurchaseReturn.SafeCurrencyMismatch': 'purchaseReturnErrors.safeCurrencyMismatch',
  'PurchaseReturn.SafeAccountMissing': 'purchaseReturnErrors.safeAccountMissing',
  'PurchaseReturn.JournalUnbalanced': 'purchaseReturnErrors.journalUnbalanced',
  'PurchaseReturn.OriginalLineNotFound': 'purchaseReturnErrors.originalLineNotFound',
  'PurchaseReturn.ReturnedQtyExceeded': 'purchaseReturnErrors.returnedQtyExceeded',
  'PurchaseReturn.PostingDayClosed': 'purchaseReturnErrors.postingDayClosed',
  'PurchaseInvoice.NotFound': 'purchaseReturnErrors.invoiceNotFound',
  'Branch.NotFound': 'purchaseReturnErrors.branchNotFound',
  'General.Forbidden': 'purchaseReturnErrors.forbidden',
  'General.BadRequest': 'purchaseReturnErrors.badRequest',
};

const PURCHASE_RETURN_ERROR_PREFIXES = ['purchaseReturnErrors'];

export function resolvePurchaseReturnError(
  err: unknown,
  i18n: I18nService,
  fallbackKey: string,
): string {
  const translated = translateFirstApiErrorCode(i18n, err, {
    explicitKeys: PURCHASE_RETURN_ERROR_KEYS,
    keyPrefixes: PURCHASE_RETURN_ERROR_PREFIXES,
  });
  if (translated) {
    return translated;
  }

  return resolveApiError(err, i18n, { fallbackKey });
}

export function isPurchaseReturnQtyExceededError(err: unknown): boolean {
  return collectApiErrorCodes(err).some((code) => code === 'PurchaseReturn.ReturnedQtyExceeded');
}
