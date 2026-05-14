import type { AbstractControl } from '@angular/forms';

/** Show inline field errors after first edit (dirty) or after blur (touched). */
export function shouldShowFieldError(c: AbstractControl | null | undefined): boolean {
  return !!c && c.invalid && (c.dirty || c.touched);
}
