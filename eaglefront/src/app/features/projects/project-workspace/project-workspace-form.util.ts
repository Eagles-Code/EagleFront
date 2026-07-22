import { AbstractControl, FormGroup, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { FORM_VALIDATION } from '../../../core/forms/form-validation.keys';
import { arabicNameValidators, englishNameValidators } from '../../../core/forms/locale-text.validators';

export const PROJECT_WORKSPACE_FIELD_ERRORS = {
  nameAr: FORM_VALIDATION.nameAr,
  nameEn: FORM_VALIDATION.nameEn,
  required: FORM_VALIDATION.requiredOnly,
  minZero: FORM_VALIDATION.minZero,
  maxValue: FORM_VALIDATION.maxValue,
  hours: {
    required: 'projectWorkspace.validation.hoursRequired',
    min: 'projectWorkspace.validation.hoursMin',
    max: 'projectWorkspace.validation.hoursMax',
  },
  completionPercentage: {
    min: 'projectWorkspace.validation.completionMin',
    max: 'projectWorkspace.validation.completionMax',
  },
  retention: {
    required: 'forms.validation.required',
    min: 'projectWorkspace.validation.retentionMin',
    max: 'projectWorkspace.validation.retentionMax',
  },
  amount: {
    required: 'forms.validation.required',
    min: 'projectWorkspace.validation.amountMin',
  },
  guid: {
    required: 'projectWorkspace.validation.selectRequired',
  },
  file: {
    required: 'projectWorkspace.validation.fileRequired',
  },
  dateRange: {
    dateRange: 'projectWorkspace.validation.dateRange',
  },
} as const;

export function requiredNonEmptyGuidValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    return value ? null : { required: true };
  };
}

export function requiredTrimmedTextValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    return value ? null : { required: true };
  };
}

export function hoursRangeValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = Number(control.value);
    if (Number.isNaN(value)) {
      return { required: true };
    }
    if (value <= 0) {
      return { min: { min: 0, actual: value } };
    }
    if (value > 24) {
      return { max: { max: 24, actual: value } };
    }
    return null;
  };
}

export function retentionPercentValidator(): ValidatorFn {
  return Validators.compose([Validators.required, Validators.min(0), Validators.max(100)])!;
}

export function positiveAmountValidator(): ValidatorFn {
  return Validators.compose([Validators.required, Validators.min(0.01)])!;
}

export function fileRequiredValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null =>
    control.value instanceof File ? null : { required: true };
}

export function finishAfterStartValidator(): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    if (!(group instanceof FormGroup)) {
      return null;
    }
    const start = group.get('startDate')?.value as string | null;
    const finish = group.get('finishDate')?.value as string | null;
    if (!start || !finish) {
      return null;
    }
    return finish >= start ? null : { dateRange: true };
  };
}

export { arabicNameValidators, englishNameValidators };
