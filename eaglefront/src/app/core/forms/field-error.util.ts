import type { AbstractControl } from '@angular/forms';

/** Show inline field errors after first edit (dirty) or after blur (touched). */
export function shouldShowFieldError(c: AbstractControl | null | undefined): boolean {
  return !!c && c.invalid && (c.dirty || c.touched);
}

const ERROR_PRIORITY = [
  'required',
  'arabicOnly',
  'arabicStartLatin',
  'englishOnly',
  'usernameStartLetter',
  'entityNameStartLetter',
  'phoneInvalid',
  'maxlength',
  'minlength',
  'email',
  'url',
  'min',
  'max',
  'pattern',
  'dateNotBefore',
  'dateRange',
  'mustSpanTwelveMonths',
  'sameAsOld',
] as const;

export type FieldErrorKey = (typeof ERROR_PRIORITY)[number] | string;

/** First validation error key to display (stable priority). */
export function getVisibleFieldErrorKey(c: AbstractControl | null | undefined): FieldErrorKey | null {
  if (!c?.errors) {
    return null;
  }
  for (const key of ERROR_PRIORITY) {
    if (key in c.errors) {
      return key;
    }
  }
  return Object.keys(c.errors)[0] ?? null;
}

export function fieldValueLength(c: AbstractControl | null | undefined): number {
  const raw = c?.value;
  if (raw == null) {
    return 0;
  }
  return String(raw).length;
}
