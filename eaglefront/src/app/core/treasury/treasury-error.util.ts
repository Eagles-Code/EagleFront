import type { I18nService } from '../i18n/i18n.service';
import { resolveApiError } from '../api/resolve-api-error.util';
import { translateFirstApiErrorCode } from '../api/translate-api-error-code.util';

const TREASURY_ERROR_KEYS: Record<string, string> = {
  'Treasury.InsufficientCash': 'treasuryErrors.insufficientCash',
  'Treasury.CashInstrumentCurrencyMismatch': 'treasuryErrors.cashCurrencyMismatch',
  'Treasury.PaymentAmountInvalid': 'treasuryErrors.paymentAmountInvalid',
  'Treasury.SafeNotFound': 'treasuryErrors.safeNotFound',
  'Treasury.BankNotFound': 'treasuryErrors.bankNotFound',
  'Treasury.ElectronicWalletNotFound': 'treasuryErrors.walletNotFound',
  'Treasury.WalletNotFound': 'treasuryErrors.walletNotFound',
  'Treasury.PaymentInstrumentRequired': 'treasuryErrors.paymentInstrumentRequired',
  'Treasury.InvalidPaymentMethod': 'treasuryErrors.invalidPaymentMethod',
};

const TREASURY_ERROR_PREFIXES = ['treasuryErrors', 'journalEntryShared.errors'];

export function resolveTreasuryError(
  err: unknown,
  i18n: I18nService,
  fallbackKey = 'treasuryErrors.generic',
): string {
  const translated = translateFirstApiErrorCode(i18n, err, {
    explicitKeys: TREASURY_ERROR_KEYS,
    keyPrefixes: TREASURY_ERROR_PREFIXES,
  });
  if (translated) {
    return translated;
  }

  return resolveApiError(err, i18n, {
    fallbackKey,
    forbiddenKey: 'treasuryErrors.forbidden',
  });
}
