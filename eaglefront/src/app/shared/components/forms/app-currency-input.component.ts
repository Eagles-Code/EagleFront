import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputNumber } from 'primeng/inputnumber';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-currency-input',
  standalone: true,
  imports: [FormsModule, InputNumber],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppCurrencyInputComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-currency-input.component.scss',
  template: `
    <p-inputnumber
      [inputId]="inputId() ?? undefined"
      [placeholder]="placeholder()"
      [attr.aria-label]="ariaLabel() ?? undefined"
      mode="currency"
      [currency]="currency()"
      [locale]="locale() ?? undefined"
      [min]="min()"
      [max]="max()"
      [disabled]="isInteractionBlocked()"
      [readonly]="readonly()"
      [invalid]="isInvalid()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
      (onBlur)="markTouched()"
    />
  `,
})
export class AppCurrencyInputComponent extends AppFormControlBase<number> {
  readonly currency = input('USD');
  readonly locale = input<string | null>(null);
  readonly min = input<number | null>(null);
  readonly max = input<number | null>(null);
}
