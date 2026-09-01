import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { Validators } from '@angular/forms';

export function optionalEmailValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = (control.value ?? '').toString().trim();
    if (!raw) {
      return null;
    }
    return Validators.email(control);
  };
}

export function emailValidators(required = true): ValidatorFn[] {
  if (required) {
    return [Validators.required, Validators.email];
  }
  return [optionalEmailValidator()];
}
