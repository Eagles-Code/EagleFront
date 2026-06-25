import type { I18nService } from '../i18n/i18n.service';
import { resolveApiError } from '../api/resolve-api-error.util';
import {
  collectApiErrorCodes,
  translateFirstApiErrorCode,
} from '../api/translate-api-error-code.util';

const SALES_INVOICE_ERROR_KEYS: Record<string, string> = {
  'SalesInvoice.NotFound': 'salesInvoiceErrors.notFound',
  'SalesInvoice.InvalidStatus': 'salesInvoiceErrors.invalidStatus',
  'SalesInvoice.NoLines': 'salesInvoiceErrors.noLines',
  'SalesInvoice.CustomerInvalid': 'salesInvoiceErrors.customerInvalid',
  'SalesInvoice.BranchWarehouseMismatch': 'salesInvoiceErrors.branchWarehouseMismatch',
  'SalesInvoice.TaxAccountRequired': 'salesInvoiceErrors.taxAccountRequired',
  'SalesInvoice.AmountMismatch': 'salesInvoiceErrors.amountMismatch',
  'SalesInvoice.AccountMissing': 'salesInvoiceErrors.accountMissing',
  'SalesInvoice.PartnerReceivableMissing': 'salesInvoiceErrors.partnerReceivableMissing',
  'SalesInvoice.SafeMissing': 'salesInvoiceErrors.safeMissing',
  'SalesInvoice.SafeCurrencyMismatch': 'salesInvoiceErrors.safeCurrencyMismatch',
  'SalesInvoice.SafeAccountMissing': 'salesInvoiceErrors.safeAccountMissing',
  'SalesInvoice.BankMissing': 'salesInvoiceErrors.bankMissing',
  'SalesInvoice.BankCurrencyMismatch': 'salesInvoiceErrors.bankCurrencyMismatch',
  'SalesInvoice.BankAccountMissing': 'salesInvoiceErrors.bankAccountMissing',
  'SalesInvoice.JournalUnbalanced': 'salesInvoiceErrors.journalUnbalanced',
  'SalesInvoice.ApprovalBlocked': 'salesInvoiceErrors.approvalBlocked',
  'SalesInvoice.PaymentSplitMismatch': 'salesInvoiceErrors.paymentSplitMismatch',
  'SalesInvoice.DefaultWarehouseMissing': 'salesInvoiceErrors.defaultWarehouseMissing',
  'SalesInvoice.CreditDueDateRequired': 'salesInvoiceErrors.creditDueDateRequired',
  'SalesInvoice.SerialInvalid': 'salesInvoiceErrors.serialInvalid',
  'SalesInvoice.ShiftNotFound': 'salesInvoiceErrors.shiftNotFound',
  'SalesInvoice.ShiftClosed': 'salesInvoiceErrors.shiftClosed',
  'SalesInvoice.NotPosInvoice': 'salesInvoiceErrors.notPosInvoice',
  'SalesInvoice.LineNotFound': 'salesInvoiceErrors.lineNotFound',
  'SalesInvoice.PostingDayClosed': 'salesInvoiceErrors.postingDayClosed',
  'Inventory.SerialRequired': 'salesInvoiceErrors.serialRequired',
  'Inventory.SerialDuplicate': 'salesInvoiceErrors.serialDuplicate',
  'Inventory.SerialQuantityMismatch': 'salesInvoiceErrors.serialQuantityMismatch',
  'Inventory.InsufficientStock': 'salesInvoiceErrors.insufficientStock',
  'Inventory.ConcurrencyConflict': 'salesInvoiceErrors.concurrencyConflict',
  'Inventory.ReservationNotFound': 'salesInvoiceErrors.reservationNotFound',
  'Inventory.ReservationInvalidState': 'salesInvoiceErrors.reservationInvalidState',
  'Inventory.BatchRequired': 'salesInvoiceErrors.batchRequired',
  'Inventory.BatchForbidden': 'salesInvoiceErrors.batchForbidden',
  'Inventory.ExpiryRequired': 'salesInvoiceErrors.expiryRequired',
  'Inventory.UnitConversionMissing': 'salesInvoiceErrors.unitConversionMissing',
  'Inventory.VariantMismatch': 'salesInvoiceErrors.variantMismatch',
  'Inventory.NotTracked': 'salesInvoiceErrors.notTracked',
  'Treasury.InsufficientCash': 'salesInvoiceErrors.insufficientCash',
  'Treasury.CashInstrumentCurrencyMismatch': 'salesInvoiceErrors.safeCurrencyMismatch',
  'Treasury.BankNotFound': 'salesInvoiceErrors.bankMissing',
  'Treasury.SafeNotFound': 'salesInvoiceErrors.safeMissing',
  'Treasury.PaymentAmountInvalid': 'salesInvoiceErrors.paymentAmountInvalid',
  'Treasury.ElectronicWalletNotFound': 'treasuryErrors.walletNotFound',
  'Treasury.WalletNotFound': 'treasuryErrors.walletNotFound',
  'Product.BarcodeNotFound': 'salesPos.errors.barcodeNotFound',
  'Product.BarcodeAmbiguous': 'salesPos.errors.barcodeAmbiguous',
  'Branch.NotFound': 'salesPos.errors.branchInvalid',
  'Sequence.NotFound': 'salesInvoiceErrors.sequenceNotFound',
  'Sequence.Inactive': 'salesInvoiceErrors.sequenceInactive',
  'General.Forbidden': 'salesInvoiceErrors.forbidden',
  'General.BadRequest': 'salesInvoiceErrors.badRequest',
};

const SALES_INVOICE_ERROR_PREFIXES = ['salesInvoiceErrors', 'treasuryErrors', 'journalEntryShared.errors'];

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
