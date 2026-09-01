import type { ValidatorFn } from '@angular/forms';
import { Validators } from '@angular/forms';
import { LOCALE_NAME_MAX_LENGTH } from './locale-text.validators';
import { isValidEntityName } from './validation-rules';

export function entityNameStartLetterValidator(): ValidatorFn {
  return (control) => {
    const raw = control.value;
    if (raw == null || String(raw).length === 0) {
      return null;
    }
    return isValidEntityName(String(raw)) ? null : { entityNameStartLetter: true };
  };
}

export function entityNameValidators(required = true): ValidatorFn[] {
  const v: ValidatorFn[] = [
    entityNameStartLetterValidator(),
    Validators.maxLength(LOCALE_NAME_MAX_LENGTH),
  ];
  if (required) {
    v.unshift(Validators.required);
  }
  return v;
}

export function optionalEntityNameValidators(): ValidatorFn[] {
  return entityNameValidators(false);
}
