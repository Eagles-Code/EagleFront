import type { ValidatorFn } from '@angular/forms';
import { Validators } from '@angular/forms';

/** Arabic script blocks + digits + whitespace. */
const ARABIC_LETTERS_SPACES = /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF0-9\s]*$/;

/** Latin letters + digits + whitespace. */
const ENGLISH_LETTERS_SPACES = /^[A-Za-z0-9\s]*$/;

/** Arabic script blocks + Latin letters + digits + whitespace. */
const ARABIC_LATIN_LETTERS_SPACES = /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FFA-Za-z0-9\s]*$/;

/** A leading Latin letter (after trimming whitespace). */
const STARTS_WITH_LATIN_LETTER = /^[A-Za-z]/;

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

/**
 * Allows Arabic + Latin letters, digits and spaces, but the value may not begin
 * with a Latin letter (the name must lead with Arabic). Useful for Arabic names
 * that embed English words/models (e.g. "موبايل iPhone").
 */
export function arabicLeadingLettersSpacesValidator(): ValidatorFn {
  return (control) => {
    const raw = control.value;
    if (raw == null || String(raw).length === 0) {
      return null;
    }
    const value = String(raw).trimStart();
    if (value.length === 0) {
      return null;
    }
    if (!ARABIC_LATIN_LETTERS_SPACES.test(value)) {
      return { arabicOnly: true };
    }
    if (STARTS_WITH_LATIN_LETTER.test(value)) {
      return { arabicStartLatin: true };
    }
    return null;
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

/** Arabic name that may embed Latin letters but must not start with one. */
export function arabicLeadingNameValidators(required = true): ValidatorFn[] {
  const v: ValidatorFn[] = [
    arabicLeadingLettersSpacesValidator(),
    Validators.maxLength(LOCALE_NAME_MAX_LENGTH),
  ];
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
