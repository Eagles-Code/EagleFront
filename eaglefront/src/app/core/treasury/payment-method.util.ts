import type { AccountingSettingDetailDto } from '../models/accounting-setting.model';
import type { SafeLedgerLookupDto } from '../models/ledger-dimension.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

/** Matches backend `PaymentMethodType` values used in sales/purchases UI. */
export const PaymentMethod = {
  Cash: 1,
  BankTransfer: 2,
  Card: 3,
  Wallet: 4,
  Cheque: 5,
  Instapay: 6,
} as const;

export type PaymentMethodValue = (typeof PaymentMethod)[keyof typeof PaymentMethod];

function normalizePaymentMethod(method: PaymentMethodValue | number | string | null | undefined): number {
  if (method === null || method === undefined || method === '') {
    return Number.NaN;
  }
  return typeof method === 'number' ? method : Number(method);
}

export function usesSafePayment(method: PaymentMethodValue | number | string): boolean {
  return normalizePaymentMethod(method) === PaymentMethod.Cash;
}

export function usesBankPayment(method: PaymentMethodValue | number | string): boolean {
  const normalized = normalizePaymentMethod(method);
  return normalized === PaymentMethod.Card || normalized === PaymentMethod.Instapay;
}

export function usesWalletPayment(method: PaymentMethodValue | number | string): boolean {
  return normalizePaymentMethod(method) === PaymentMethod.Wallet;
}

export function usesChequePayment(method: PaymentMethodValue | number | string): boolean {
  return normalizePaymentMethod(method) === PaymentMethod.Cheque;
}

export function usesBankOrChequePicker(method: PaymentMethodValue | number): boolean {
  return usesBankPayment(method) || usesChequePayment(method);
}

export function requiresPaymentReference(method: PaymentMethodValue | number | string): boolean {
  const normalized = normalizePaymentMethod(method);
  return (
    normalized === PaymentMethod.Card ||
    normalized === PaymentMethod.Cheque ||
    normalized === PaymentMethod.Instapay
  );
}

export function requiresMandatoryPaymentReference(method: PaymentMethodValue | number | string): boolean {
  const normalized = normalizePaymentMethod(method);
  return normalized === PaymentMethod.Card || normalized === PaymentMethod.Cheque;
}

export function paymentReferenceLabelKey(method: PaymentMethodValue | number | string): string {
  const normalized = normalizePaymentMethod(method);
  if (normalized === PaymentMethod.Cheque) {
    return 'paymentMethod.chequeNumber';
  }
  if (normalized === PaymentMethod.Card) {
    return 'paymentMethod.cardReference';
  }
  if (normalized === PaymentMethod.Instapay) {
    return 'paymentMethod.instapayReference';
  }
  return 'paymentMethod.reference';
}

export function resolveDefaultBankPublicId(
  method: PaymentMethodValue | number | string,
  settings: Pick<
    AccountingSettingDetailDto,
    'defaultCardBankAccountPublicId' | 'defaultInstapayBankAccountPublicId'
  > | null | undefined,
): string | null {
  if (!settings) {
    return null;
  }
  const normalized = normalizePaymentMethod(method);
  if (normalized === PaymentMethod.Card || normalized === PaymentMethod.Cheque) {
    return settings.defaultCardBankAccountPublicId;
  }
  if (normalized === PaymentMethod.Instapay) {
    return settings.defaultInstapayBankAccountPublicId;
  }
  return null;
}

export function resolveDefaultSafePublicId(
  method: PaymentMethodValue | number,
  safes: Pick<SafeLedgerLookupDto, 'publicId' | 'isMain'>[],
): string | null {
  if (!usesSafePayment(method) || safes.length === 0) {
    return null;
  }
  const main = safes.find((s) => s.isMain);
  const pick = main ?? safes[0];
  const id = normalizeGuidString(pick.publicId) || pick.publicId;
  return id || null;
}

/** Sort options so the default account appears first in dropdowns. */
export function sortWithDefaultFirst<T extends { publicId: string }>(
  items: T[],
  defaultPublicId: string | null | undefined,
): T[] {
  const defaultId = normalizeGuidString(defaultPublicId ?? '');
  if (!defaultId) {
    return items;
  }
  return [...items].sort((a, b) => {
    const aDefault = normalizeGuidString(a.publicId) === defaultId;
    const bDefault = normalizeGuidString(b.publicId) === defaultId;
    if (aDefault === bDefault) {
      return 0;
    }
    return aDefault ? -1 : 1;
  });
}

export function resolveDefaultWalletPublicId(
  method: PaymentMethodValue | number | string,
  settings: Pick<AccountingSettingDetailDto, 'defaultElectronicWalletPublicId'> | null | undefined,
): string | null {
  if (!settings || normalizePaymentMethod(method) !== PaymentMethod.Wallet) {
    return null;
  }
  return settings.defaultElectronicWalletPublicId;
}
