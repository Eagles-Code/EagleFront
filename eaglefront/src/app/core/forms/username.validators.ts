import type { ValidatorFn } from '@angular/forms';
import { Validators } from '@angular/forms';
import { isValidUsername } from './validation-rules';

export const USERNAME_MAX_LENGTH = 64;

export function usernameStartLetterValidator(): ValidatorFn {
  return (control) => {
    const raw = control.value;
    if (raw == null || String(raw).length === 0) {
      return null;
    }
    return isValidUsername(String(raw)) ? null : { usernameStartLetter: true };
  };
}

export function usernameValidators(required = true): ValidatorFn[] {
  const v: ValidatorFn[] = [
    usernameStartLetterValidator(),
    Validators.maxLength(USERNAME_MAX_LENGTH),
  ];
  if (required) {
    v.unshift(Validators.required);
  }
  return v;
}
