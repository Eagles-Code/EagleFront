import type { ValidatorFn } from '@angular/forms';
import { Validators } from '@angular/forms';
import { LOCALE_DESCRIPTION_MAX_LENGTH } from './locale-text.validators';

/** Description accepts any characters; only max length is enforced. */
export function descriptionValidators(required = false): ValidatorFn[] {
  const v: ValidatorFn[] = [Validators.maxLength(LOCALE_DESCRIPTION_MAX_LENGTH)];
  if (required) {
    v.unshift(Validators.required);
  }
  return v;
}

export function optionalDescriptionValidators(): ValidatorFn[] {
  return descriptionValidators(false);
}
