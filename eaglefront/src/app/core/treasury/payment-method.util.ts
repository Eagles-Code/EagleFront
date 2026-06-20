import type { AccountingSettingDetailDto } from '../models/accounting-setting.model';

/** Matches backend `PaymentMethodType` values used in sales/purchases UI. */
export const PaymentMethod = {
  Cash: 1,
  Card: 3,
  Cheque: 5,
  Instapay: 6,
} as const;

export type PaymentMethodValue = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export function usesSafePayment(method: PaymentMethodValue | number): boolean {
  return method === PaymentMethod.Cash;
}

export function usesBankPayment(method: PaymentMethodValue | number): boolean {
  return method === PaymentMethod.Card || method === PaymentMethod.Instapay;
}

export function usesChequePayment(method: PaymentMethodValue | number): boolean {
  return method === PaymentMethod.Cheque;
}

export function usesBankOrChequePicker(method: PaymentMethodValue | number): boolean {
  return usesBankPayment(method) || usesChequePayment(method);
}

export function requiresPaymentReference(method: PaymentMethodValue | number): boolean {
  return (
    method === PaymentMethod.Card ||
    method === PaymentMethod.Cheque ||
    method === PaymentMethod.Instapay
  );
}

export function requiresMandatoryPaymentReference(method: PaymentMethodValue | number): boolean {
  return method === PaymentMethod.Card || method === PaymentMethod.Cheque;
}

export function resolveDefaultBankPublicId(
  method: PaymentMethodValue | number,
  settings: Pick<
    AccountingSettingDetailDto,
    'defaultCardBankAccountPublicId' | 'defaultInstapayBankAccountPublicId'
  > | null | undefined,
): string | null {
  if (!settings) {
    return null;
  }
  if (method === PaymentMethod.Card) {
    return settings.defaultCardBankAccountPublicId;
  }
  if (method === PaymentMethod.Instapay) {
    return settings.defaultInstapayBankAccountPublicId;
  }
  return null;
}
