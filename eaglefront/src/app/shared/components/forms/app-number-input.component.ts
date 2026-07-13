import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputNumber } from 'primeng/inputnumber';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-number-input',
  standalone: true,
  imports: [FormsModule, InputNumber],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppNumberInputComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-number-input.component.scss',
  template: `
    <p-inputnumber
      [inputId]="inputId() ?? undefined"
      [placeholder]="placeholder()"
      [attr.aria-label]="ariaLabel() ?? undefined"
      [min]="min()"
      [max]="max()"
      [step]="step()"
      [mode]="mode()"
      [prefix]="prefix() ?? undefined"
      [suffix]="suffix() ?? undefined"
      [disabled]="isInteractionBlocked()"
      [readonly]="readonly()"
      [invalid]="isInvalid()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
      (onBlur)="markTouched()"
    />
  `,
})
export class AppNumberInputComponent extends AppFormControlBase<number> {
  readonly min = input<number | null>(null);
  readonly max = input<number | null>(null);
  readonly step = input(1);
  readonly mode = input<'decimal' | 'currency'>('decimal');
  readonly prefix = input<string | null>(null);
  readonly suffix = input<string | null>(null);
}
