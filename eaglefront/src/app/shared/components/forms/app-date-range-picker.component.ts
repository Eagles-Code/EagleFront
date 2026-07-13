import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePicker } from 'primeng/datepicker';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-date-range-picker',
  standalone: true,
  imports: [FormsModule, DatePicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppDateRangePickerComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-date-range-picker.component.scss',
  template: `
    <p-datepicker
      selectionMode="range"
      [inputId]="inputId() ?? undefined"
      [placeholder]="placeholder()"
      [attr.aria-label]="ariaLabel() ?? undefined"
      [minDate]="minDate()"
      [maxDate]="maxDate()"
      [showIcon]="showIcon()"
      [dateFormat]="dateFormat()"
      [disabled]="isInteractionBlocked()"
      [readonlyInput]="readonly()"
      [invalid]="isInvalid()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
      (onBlur)="markTouched()"
    />
  `,
})
export class AppDateRangePickerComponent extends AppFormControlBase<Date[]> {
  readonly minDate = input<Date | null>(null);
  readonly maxDate = input<Date | null>(null);
  readonly showIcon = input(true);
  readonly dateFormat = input('dd/mm/yy');
}
