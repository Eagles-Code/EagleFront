import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

function isoDateValue(raw: unknown): string {
  if (raw == null) {
    return '';
  }
  return String(raw).trim().slice(0, 10);
}

/** FormGroup: `toField` must not be before `fromField` (ISO yyyy-MM-dd strings). */
export function dateRangeGroupValidator(fromField: string, toField: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const from = isoDateValue(group.get(fromField)?.value);
    const to = isoDateValue(group.get(toField)?.value);
    if (!from || !to) {
      return null;
    }
    return to >= from ? null : { dateRange: { fromField, toField } };
  };
}

/** FormGroup: `childField` must not be before `parentField`. */
export function dateNotBeforeValidator(parentField: string, childField: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const parent = isoDateValue(group.get(parentField)?.value);
    const child = isoDateValue(group.get(childField)?.value);
    if (!parent || !child) {
      return null;
    }
    return child >= parent ? null : { dateNotBefore: { parentField, childField } };
  };
}

/** Single control: value must be >= minIso (yyyy-MM-dd). */
export function dateMinValidator(minIso: string | null | undefined): ValidatorFn {
  return (control) => {
    const min = isoDateValue(minIso);
    const value = isoDateValue(control.value);
    if (!min || !value) {
      return null;
    }
    return value >= min ? null : { dateNotBefore: { min } };
  };
}
