import type { ValidatorFn } from '@angular/forms';
import { Validators } from '@angular/forms';
import { isValidPhoneForCountry } from '../phone/phone-format.util';

export const PHONE_MAX_LENGTH = 20;

/** Phone validator using a fixed country code (ISO alpha-2). */
export function phoneValidatorForCountry(countryCode: string | null | undefined): ValidatorFn {
  return (control) => {
    const raw = control.value;
    if (raw == null || String(raw).trim().length === 0) {
      return null;
    }
    return isValidPhoneForCountry(String(raw), countryCode) ? null : { phoneInvalid: true };
  };
}

export function phoneValidators(countryCode: string | null | undefined, required = false): ValidatorFn[] {
  const v: ValidatorFn[] = [phoneValidatorForCountry(countryCode), Validators.maxLength(PHONE_MAX_LENGTH)];
  if (required) {
    v.unshift(Validators.required);
  }
  return v;
}

export function optionalPhoneValidators(countryCode: string | null | undefined): ValidatorFn[] {
  return phoneValidators(countryCode, false);
}
