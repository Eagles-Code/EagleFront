import { forwardRef, type Provider, type Type } from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * Registers a shared form control as a ControlValueAccessor.
 * Use in the concrete component's `providers` array.
 */
export function provideAppFormControl(component: Type<unknown>): Provider {
  return {
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => component),
    multi: true,
  };
}
