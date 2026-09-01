import type { ValidatorFn } from '@angular/forms';
import { Validators } from '@angular/forms';
import { isArabicPersonName, isEnglishPersonName } from './validation-rules';

/** Arabic script blocks + whitespace only (person names). */
const ARABIC_LETTERS_SPACES = /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\s]*$/;

/** Latin letters + whitespace only (person names). */
const ENGLISH_LETTERS_SPACES = /^[A-Za-z\s]*$/;

/** Arabic script blocks + Latin letters + digits + whitespace (legacy entity names). */
const ARABIC_LATIN_LETTERS_SPACES = /^[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FFA-Za-z0-9\s]*$/;

/** A leading Latin letter (after trimming whitespace). */
const STARTS_WITH_LATIN_LETTER = /^[A-Za-z]/;

export const LOCALE_NAME_MAX_LENGTH = 250;
export const LOCALE_DESCRIPTION_MAX_LENGTH = 500;
export const CODE_MAX_LENGTH = 64;

export type PersonNameLocale = 'ar' | 'en';

export function arabicLettersSpacesValidator(): ValidatorFn {
  return (control) => {
    const raw = control.value;
    if (raw == null || String(raw).length === 0) {
      return null;
    }
    return isArabicPersonName(String(raw)) ? null : { arabicOnly: true };
  };
}

export function englishLettersSpacesValidator(): ValidatorFn {
  return (control) => {
    const raw = control.value;
    if (raw == null || String(raw).length === 0) {
      return null;
    }
    return isEnglishPersonName(String(raw)) ? null : { englishOnly: true };
  };
}

/**
 * Allows Arabic + Latin letters, digits and spaces, but the value may not begin
 * with a Latin letter (the name must lead with Arabic). Useful for Arabic names
 * that embed English words/models (e.g. "موبايل iPhone").
 * @deprecated Prefer entityNameValidators() for product/organization names.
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

/** Person name validators — Arabic or English letters and spaces only. */
export function personNameValidators(locale: PersonNameLocale, required = true): ValidatorFn[] {
  return locale === 'ar' ? arabicNameValidators(required) : englishNameValidators(required);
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

/** @deprecated Use descriptionValidators() from description.validators.ts */
export function arabicDescriptionValidators(): ValidatorFn[] {
  return [Validators.maxLength(LOCALE_DESCRIPTION_MAX_LENGTH)];
}

/** @deprecated Use descriptionValidators() from description.validators.ts */
export function englishDescriptionValidators(): ValidatorFn[] {
  return [Validators.maxLength(LOCALE_DESCRIPTION_MAX_LENGTH)];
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
