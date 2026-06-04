import type { ValidatorFn } from '@angular/forms';
import { Validators } from '@angular/forms';

/** Arabic script blocks + digits + whitespace. */
const ARABIC_LETTERS_SPACES = /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF0-9\s]*$/;

/** Latin letters + digits + whitespace. */
const ENGLISH_LETTERS_SPACES = /^[A-Za-z0-9\s]*$/;

export const LOCALE_NAME_MAX_LENGTH = 250;
export const LOCALE_DESCRIPTION_MAX_LENGTH = 500;
export const CODE_MAX_LENGTH = 64;

export function arabicLettersSpacesValidator(): ValidatorFn {
  return (control) => {
    const raw = control.value;
    if (raw == null || String(raw).length === 0) {
      return null;
    }
    return ARABIC_LETTERS_SPACES.test(String(raw)) ? null : { arabicOnly: true };
  };
}

export function englishLettersSpacesValidator(): ValidatorFn {
  return (control) => {
    const raw = control.value;
    if (raw == null || String(raw).length === 0) {
      return null;
    }
    return ENGLISH_LETTERS_SPACES.test(String(raw)) ? null : { englishOnly: true };
  };
}

export function arabicNameValidators(required = true): ValidatorFn[] {
  const v: ValidatorFn[] = [arabicLettersSpacesValidator(), Validators.maxLength(LOCALE_NAME_MAX_LENGTH)];
  if (required) {
    v.unshift(Validators.required);
  }
  return v;
}

export function englishNameValidators(required = true): ValidatorFn[] {
  const v: ValidatorFn[] = [englishLettersSpacesValidator(), Validators.maxLength(LOCALE_NAME_MAX_LENGTH)];
  if (required) {
    v.unshift(Validators.required);
  }
  return v;
}

export function arabicDescriptionValidators(): ValidatorFn[] {
  return [arabicLettersSpacesValidator(), Validators.maxLength(LOCALE_DESCRIPTION_MAX_LENGTH)];
}

export function englishDescriptionValidators(): ValidatorFn[] {
  return [englishLettersSpacesValidator(), Validators.maxLength(LOCALE_DESCRIPTION_MAX_LENGTH)];
}

export function optionalArabicNameValidators(): ValidatorFn[] {
  return arabicNameValidators(false);
}

export function optionalEnglishNameValidators(): ValidatorFn[] {
  return englishNameValidators(false);
}

export function codeValidators(required = true): ValidatorFn[] {
  const v: ValidatorFn[] = [Validators.maxLength(CODE_MAX_LENGTH)];
  if (required) {
    v.unshift(Validators.required);
  }
  return v;
}
