import { Directive, Injector, inject, input, model, signal } from '@angular/core';
import {
  type AbstractControl,
  type ControlValueAccessor,
  NgControl,
} from '@angular/forms';
import { AppControlBase } from './app-control.base';

/**
 * Shared value-control contract: signal `model()` + Reactive Forms CVA.
 * Concrete controls must call `provideAppFormControl(MyComponent)` in providers
 * and route UI changes through `onValueChange` / `markTouched`.
 */
@Directive()
export abstract class AppFormControlBase<T> extends AppControlBase implements ControlValueAccessor {
  private readonly injector = inject(Injector);

  readonly value = model<T | null>(null);
  readonly control = input<AbstractControl | null>(null);
  readonly placeholder = input<string>('');
  readonly name = input<string | null>(null);
  readonly autocomplete = input<string | null>(null);

  /** Disabled state applied by Reactive Forms via setDisabledState. */
  protected readonly formDisabled = signal(false);

  private ngControl: NgControl | null = null;
  private onChangeFn: (value: T | null) => void = () => {};
  private onTouchedFn: () => void = () => {};

  constructor() {
    super();
    // Resolve NgControl after CVA registration to avoid circular DI.
    queueMicrotask(() => {
      this.ngControl = this.injector.get(NgControl, null, { optional: true, self: true });
    });
  }

  writeValue(value: T | null): void {
    this.value.set(value ?? null);
  }

  registerOnChange(fn: (value: T | null) => void): void {
    this.onChangeFn = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouchedFn = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
  }

  /** Call from templates when the underlying PrimeNG control emits a value. */
  protected onValueChange(value: T | null): void {
    this.value.set(value);
    this.onChangeFn(value);
    this.markTouched();
  }

  protected markTouched(): void {
    this.onTouchedFn();
  }

  protected override isInteractionBlocked(): boolean {
    return this.disabled() || this.formDisabled() || this.loading();
  }

  protected isInvalid(): boolean {
    if (this.invalid()) {
      return true;
    }
    const c = this.boundControl();
    return !!c && c.invalid && (c.dirty || c.touched);
  }

  protected boundControl(): AbstractControl | null {
    return this.control() ?? this.ngControl?.control ?? null;
  }
}
