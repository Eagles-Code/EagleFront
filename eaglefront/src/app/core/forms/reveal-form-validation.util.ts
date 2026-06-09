import type { WritableSignal } from '@angular/core';
import type { AbstractControl, FormGroup } from '@angular/forms';

type ValidatableForm = Pick<FormGroup, 'controls' | 'markAllAsTouched'>;

/** After a failed save, show inline errors under every invalid field. */
export function revealFormValidationErrors(
  form: ValidatableForm,
  showFieldErrors?: WritableSignal<boolean>,
): void {
  showFieldErrors?.set(true);
  form.markAllAsTouched();
  for (const control of Object.values(form.controls)) {
    if (control.invalid) {
      control.markAsDirty();
      control.updateValueAndValidity({ emitEvent: true });
    }
  }
}

export function clearFormValidationReveal(showFieldErrors?: WritableSignal<boolean>): void {
  showFieldErrors?.set(false);
}

/** Mark invalid controls in a nested form array row (e.g. journal lines). */
export function revealInvalidControls(controls: Record<string, AbstractControl>): void {
  for (const control of Object.values(controls)) {
    if (control.invalid) {
      control.markAsTouched();
      control.markAsDirty();
      control.updateValueAndValidity({ emitEvent: true });
    }
  }
}
