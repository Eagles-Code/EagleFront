import {
  ChangeDetectionStrategy,
  Component,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  ControlValueAccessor,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { AuthService } from '../../auth/auth.service';
import { phoneExampleForCountry } from '../../phone/phone-format.util';

@Component({
  selector: 'app-phone-input',
  standalone: true,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => AppPhoneInputComponent),
      multi: true,
    },
  ],
  template: `
    <input
      type="tel"
      class="app-input"
      [class.app-input--compact]="compact()"
      [placeholder]="resolvedPlaceholder()"
      [disabled]="disabled()"
      [value]="value()"
      (input)="onInput($event)"
      (blur)="onTouched()"
    />
  `,
  styleUrl: './app-phone-input.component.scss',
})
export class AppPhoneInputComponent implements ControlValueAccessor {
  readonly compact = input(false);
  readonly placeholder = input<string | null>(null);

  private readonly auth = inject(AuthService);

  protected readonly value = signal('');
  protected disabled = signal(false);

  private onChange: (v: string) => void = () => undefined;
  onTouched: () => void = () => undefined;

  protected resolvedPlaceholder(): string {
    if (this.placeholder()) {
      return this.placeholder()!;
    }
    const country = this.auth.user()?.systemUiPreferences?.defaultCountryCode;
    return phoneExampleForCountry(country);
  }

  writeValue(value: string | null): void {
    this.value.set(value ?? '');
  }

  registerOnChange(fn: (v: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected onInput(event: Event): void {
    const v = (event.target as HTMLInputElement).value;
    this.value.set(v);
    this.onChange(v);
  }
}
