import {
  ChangeDetectionStrategy,
  Component,
  forwardRef,
  input,
  output,
  signal,
} from '@angular/core';
import {
  ControlValueAccessor,
  FormsModule,
  NG_VALUE_ACCESSOR,
} from '@angular/forms';
import { clampDateRangeTo } from '../validation-rules';
import { AppDateInputComponent } from './app-date-input.component';

export interface DateRangeValue {
  from: string;
  to: string;
}

@Component({
  selector: 'app-management-date-range',
  standalone: true,
  imports: [FormsModule, AppDateInputComponent],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ManagementDateRangeComponent),
      multi: true,
    },
  ],
  template: `
    <div class="app-date-range app-filter-bar" [class.app-date-range--compact]="compact()">
      <app-date-input
        class="app-filter-control"
        [compact]="compact()"
        [placeholder]="fromLabel()"
        [ngModel]="from()"
        (ngModelChange)="onFromChange($event)"
      />
      <app-date-input
        class="app-filter-control"
        [compact]="compact()"
        [placeholder]="toLabel()"
        [min]="from()"
        [ngModel]="to()"
        (ngModelChange)="onToChange($event)"
      />
    </div>
  `,
  styleUrl: './management-date-range.component.scss',
})
export class ManagementDateRangeComponent implements ControlValueAccessor {
  readonly compact = input(true);
  readonly fromLabel = input('');
  readonly toLabel = input('');

  readonly rangeChange = output<DateRangeValue>();

  protected readonly from = signal('');
  protected readonly to = signal('');

  private onChange: (v: DateRangeValue) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: DateRangeValue | null): void {
    this.from.set(value?.from ?? '');
    this.to.set(value?.to ?? '');
  }

  registerOnChange(fn: (v: DateRangeValue) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  protected onFromChange(from: string): void {
    const clamped = clampDateRangeTo(from, this.to());
    this.from.set(clamped.from);
    this.to.set(clamped.to);
    this.emit();
  }

  protected onToChange(to: string): void {
    const from = this.from();
    if (from && to && to < from) {
      this.to.set('');
    } else {
      this.to.set(to);
    }
    this.emit();
  }

  private emit(): void {
    const value = { from: this.from(), to: this.to() };
    this.onChange(value);
    this.rangeChange.emit(value);
    this.onTouched();
  }
}
