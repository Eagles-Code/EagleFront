import type { I18nService } from '../i18n/i18n.service';
import { resolveApiError } from '../api/resolve-api-error.util';
import { translateFirstApiErrorCode } from '../api/translate-api-error-code.util';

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
  'PurchaseInvoice.PaymentInstrumentRequired': 'purchaseInvoiceErrors.paymentInstrumentRequired',
  'PurchaseInvoice.BudgetExceeded': 'purchaseInvoiceErrors.budgetExceeded',
  'PurchaseOrder.AlreadyLinkedToInvoice': 'purchaseInvoiceErrors.purchaseOrderAlreadyLinked',
  'Treasury.InsufficientCash': 'purchaseInvoiceErrors.insufficientCash',
  'Treasury.CashInstrumentCurrencyMismatch': 'purchaseInvoiceErrors.safeCurrencyMismatch',
  'Treasury.BankNotFound': 'purchaseInvoiceErrors.bankNotFound',
  'Treasury.SafeNotFound': 'purchaseInvoiceErrors.safeMissing',
  'Treasury.PaymentAmountInvalid': 'purchaseInvoiceErrors.paymentAmountInvalid',
  'Treasury.ElectronicWalletNotFound': 'treasuryErrors.walletNotFound',
  'Treasury.WalletNotFound': 'treasuryErrors.walletNotFound',
  'Sequence.NotFound': 'purchaseInvoiceErrors.sequenceNotFound',
  'Sequence.Inactive': 'purchaseInvoiceErrors.sequenceInactive',
  'Inventory.ConcurrencyConflict': 'purchaseInvoiceErrors.concurrencyConflict',
  'Inventory.SerialRequired': 'purchaseInvoiceErrors.serialRequired',
  'Inventory.SerialDuplicate': 'purchaseInvoiceErrors.serialDuplicate',
  'Inventory.SerialQuantityMismatch': 'purchaseInvoiceErrors.serialQuantityMismatch',
  'Inventory.BatchRequired': 'purchaseInvoiceErrors.batchRequired',
  'Inventory.BatchForbidden': 'purchaseInvoiceErrors.batchForbidden',
  'Inventory.ExpiryRequired': 'purchaseInvoiceErrors.expiryRequired',
  'Inventory.UnitConversionMissing': 'purchaseInvoiceErrors.unitConversionMissing',
  'Inventory.VariantMismatch': 'purchaseInvoiceErrors.variantMismatch',
  'Inventory.NotTracked': 'purchaseInvoiceErrors.notTracked',
  'PurchaseInvoice.SerialInvalid': 'purchaseInvoiceErrors.serialAlreadyRegistered',
  'General.Forbidden': 'purchaseInvoiceErrors.forbidden',
  'General.BadRequest': 'purchaseInvoiceErrors.badRequest',
};

const PURCHASE_INVOICE_ERROR_PREFIXES = ['purchaseInvoiceErrors', 'treasuryErrors', 'journalEntryShared.errors'];

export function resolvePurchaseInvoiceError(err: unknown, i18n: I18nService, fallbackKey: string): string {
  const translated = translateFirstApiErrorCode(i18n, err, {
    explicitKeys: PURCHASE_INVOICE_ERROR_KEYS,
    keyPrefixes: PURCHASE_INVOICE_ERROR_PREFIXES,
  });
  if (translated) {
    return translated;
  }

  return resolveApiError(err, i18n, { fallbackKey });
}
