import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePicker } from 'primeng/datepicker';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-datepicker',
  standalone: true,
  imports: [FormsModule, DatePicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppDatepickerComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-datepicker.component.scss',
  template: `
    <p-datepicker
      [inputId]="inputId() ?? undefined"
      [placeholder]="placeholder()"
      [attr.aria-label]="ariaLabel() ?? undefined"
      [minDate]="minDate()"
      [maxDate]="maxDate()"
      [showIcon]="showIcon()"
      [iconDisplay]="iconDisplay()"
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
export class AppDatepickerComponent extends AppFormControlBase<Date> {
  readonly minDate = input<Date | null>(null);
  readonly maxDate = input<Date | null>(null);
  readonly showIcon = input(true);
  readonly iconDisplay = input<'input' | 'button'>('button');
  readonly dateFormat = input('dd/mm/yy');
}
