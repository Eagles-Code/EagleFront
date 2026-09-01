import type { ValidatorFn } from '@angular/forms';
import { Validators } from '@angular/forms';

export const DECIMAL_AMOUNT_MIN = 0.1;

export function decimalAmountValidators(min = DECIMAL_AMOUNT_MIN, required = false): ValidatorFn[] {
  const v: ValidatorFn[] = [Validators.min(min)];
  if (required) {
    v.unshift(Validators.required);
  }
  return v;
}

/** Reject negative decimal strings at input time (used by AppDecimalInput). */
export function isNegativeDecimalString(raw: string): boolean {
  const t = raw.trim().replace(/,/g, '');
  if (!t || t === '.' || t === '-') {
    return t === '-';
  }
  const n = Number(t);
  return Number.isFinite(n) && n < 0;
}
