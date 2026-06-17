import type { I18nService } from '../i18n/i18n.service';
import { resolveApiError } from '../api/resolve-api-error.util';
import {
  collectApiErrorCodes,
  translateFirstApiErrorCode,
} from '../api/translate-api-error-code.util';

const SALES_INVOICE_ERROR_KEYS: Record<string, string> = {
  'SalesInvoice.NotFound': 'salesInvoiceErrors.notFound',
  'SalesInvoice.NotPosInvoice': 'salesInvoiceErrors.notPosInvoice',
  'SalesInvoice.ShiftNotFound': 'salesInvoiceErrors.shiftNotFound',
  'SalesInvoice.ShiftClosed': 'salesInvoiceErrors.shiftClosed',
  'SalesInvoice.SafeMissing': 'salesInvoiceErrors.safeMissing',
  'SalesInvoice.CustomerInvalid': 'salesInvoiceErrors.customerInvalid',
  'SalesInvoice.BranchWarehouseMismatch': 'salesInvoiceErrors.branchWarehouseMismatch',
  'SalesInvoice.AmountMismatch': 'salesInvoiceErrors.amountMismatch',
  'SalesInvoice.DefaultWarehouseMissing': 'salesInvoiceErrors.defaultWarehouseMissing',
  'SalesInvoice_SerialInvalid': 'salesInvoiceErrors.serialInvalid',
  'SalesInvoice.SerialInvalid': 'salesInvoiceErrors.serialInvalid',
  'Product.BarcodeNotFound': 'salesPos.errors.barcodeNotFound',
  'Product.BarcodeAmbiguous': 'salesPos.errors.barcodeAmbiguous',
  'Branch.NotFound': 'salesPos.errors.branchInvalid',
  'Sequence.NotFound': 'salesInvoiceErrors.sequenceNotFound',
  'Sequence.Inactive': 'salesInvoiceErrors.sequenceInactive',
  'General.Forbidden': 'salesInvoiceErrors.forbidden',
  'General.BadRequest': 'salesInvoiceErrors.badRequest',
};

const SALES_INVOICE_ERROR_PREFIXES = ['salesInvoiceErrors', 'journalEntryShared.errors'];

export function isSalesSequenceConfigurationError(err: unknown): boolean {
  return collectApiErrorCodes(err).some(
    (code) => code === 'Sequence.NotFound' || code === 'Sequence.Inactive',
  );
}

export function resolveSalesInvoiceError(
  err: unknown,
  i18n: I18nService,
  fallbackKey: string,
): string {
  const translated = translateFirstApiErrorCode(i18n, err, {
    explicitKeys: SALES_INVOICE_ERROR_KEYS,
    keyPrefixes: SALES_INVOICE_ERROR_PREFIXES,
  });
  if (translated) {
    return translated;
  }

  return resolveApiError(err, i18n, { fallbackKey });
}
