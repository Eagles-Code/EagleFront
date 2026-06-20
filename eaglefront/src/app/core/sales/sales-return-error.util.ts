import type { I18nService } from '../i18n/i18n.service';
import { resolveApiError } from '../api/resolve-api-error.util';
import {
  collectApiErrorCodes,
  translateFirstApiErrorCode,
} from '../api/translate-api-error-code.util';

const SALES_RETURN_ERROR_KEYS: Record<string, string> = {
  'SalesReturn.NotFound': 'salesReturnErrors.notFound',
  'SalesReturn.InvalidStatus': 'salesReturnErrors.invalidStatus',
  'SalesReturn.NoLines': 'salesReturnErrors.noLines',
  'SalesReturn.CustomerInvalid': 'salesReturnErrors.customerInvalid',
  'SalesReturn.BranchWarehouseMismatch': 'salesReturnErrors.branchWarehouseMismatch',
  'SalesReturn.AmountMismatch': 'salesReturnErrors.amountMismatch',
  'SalesReturn.OriginalInvoiceRequired': 'salesReturnErrors.originalInvoiceRequired',
  'SalesReturn.InvoiceCustomerMismatch': 'salesReturnErrors.invoiceCustomerMismatch',
  'SalesReturn.OriginalInvoiceNotPosted': 'salesReturnErrors.originalInvoiceNotPosted',
  'SalesReturn.AccountMissing': 'salesReturnErrors.accountMissing',
  'SalesReturn.PartnerReceivableMissing': 'salesReturnErrors.partnerReceivableMissing',
  'SalesReturn.SafeMissing': 'salesReturnErrors.safeMissing',
  'SalesReturn.BankMissing': 'salesReturnErrors.bankMissing',
  'SalesReturn.JournalUnbalanced': 'salesReturnErrors.journalUnbalanced',
  'SalesReturn.OriginalLineNotFound': 'salesReturnErrors.originalLineNotFound',
  'SalesReturn.ReturnedQtyExceeded': 'salesReturnErrors.returnedQtyExceeded',
  'SalesReturn.RefundSplitMismatch': 'salesReturnErrors.refundSplitMismatch',
  'SalesReturn.RefundSplitInvalidAmount': 'salesReturnErrors.refundSplitInvalidAmount',
  'SalesReturn.ApprovalBlocked': 'salesReturnErrors.approvalBlocked',
  'SalesReturn.PostingDayClosed': 'salesReturnErrors.postingDayClosed',
  'SalesInvoice.NotFound': 'salesReturnErrors.invoiceNotFound',
  'Branch.NotFound': 'salesReturnErrors.branchNotFound',
  'General.Forbidden': 'salesReturnErrors.forbidden',
  'General.BadRequest': 'salesReturnErrors.badRequest',
};

const SALES_RETURN_ERROR_PREFIXES = ['salesReturnErrors'];

export function resolveSalesReturnError(
  err: unknown,
  i18n: I18nService,
  fallbackKey: string,
): string {
  const translated = translateFirstApiErrorCode(i18n, err, {
    explicitKeys: SALES_RETURN_ERROR_KEYS,
    keyPrefixes: SALES_RETURN_ERROR_PREFIXES,
  });
  if (translated) {
    return translated;
  }

  return resolveApiError(err, i18n, { fallbackKey });
}

export function isSalesReturnQtyExceededError(err: unknown): boolean {
  return collectApiErrorCodes(err).some((code) => code === 'SalesReturn.ReturnedQtyExceeded');
}
