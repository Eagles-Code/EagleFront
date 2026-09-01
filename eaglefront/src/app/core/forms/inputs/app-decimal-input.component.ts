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
import { DisplayFormatService } from '../../format/display-format.service';
import { DECIMAL_AMOUNT_MIN } from '../decimal.validators';
import { parseDecimalInput, sanitizeDecimalInput } from '../../util/sanitize-decimal-input';

@Component({
  selector: 'app-decimal-input',
  standalone: true,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => AppDecimalInputComponent),
      multi: true,
    },
  ],
  template: `
    <input
      type="text"
      inputmode="decimal"
      class="app-input"
      [class.app-input--compact]="compact()"
      [placeholder]="placeholder()"
      [disabled]="disabled()"
      [value]="displayValue()"
      (input)="onInput($event)"
      (blur)="onBlur()"
    />
  `,
  styleUrl: './app-decimal-input.component.scss',
})
export class AppDecimalInputComponent implements ControlValueAccessor {
  readonly min = input(DECIMAL_AMOUNT_MIN);
  readonly compact = input(false);
  readonly placeholder = input('');

  private readonly displayFormat = inject(DisplayFormatService);

  protected readonly displayValue = signal('');
  protected disabled = signal(false);

  private numericValue: number | null = null;
  private onChange: (v: number | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: number | string | null): void {
    if (value === null || value === undefined || value === '') {
      this.numericValue = null;
      this.displayValue.set('');
      return;
    }
    const n = typeof value === 'number' ? value : parseDecimalInput(String(value));
    this.numericValue = n;
    this.displayValue.set(n === null ? String(value) : String(n));
  }

  registerOnChange(fn: (v: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected onInput(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    if (raw.trim().startsWith('-')) {
      (event.target as HTMLInputElement).value = this.displayValue();
      return;
    }
    const maxFrac = this.displayFormat.maxFractionDigits();
    const sanitized = sanitizeDecimalInput(raw, maxFrac);
    this.displayValue.set(sanitized);
    const parsed = parseDecimalInput(sanitized);
    this.numericValue = parsed;
    this.onChange(parsed);
  }

  protected onBlur(): void {
    const min = this.min();
    if (this.numericValue !== null && this.numericValue < min) {
      this.numericValue = null;
      this.displayValue.set('');
      this.onChange(null);
    }
    this.onTouched();
  }
}
