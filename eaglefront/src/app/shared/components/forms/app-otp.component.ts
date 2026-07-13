import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputOtp } from 'primeng/inputotp';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-otp',
  standalone: true,
  imports: [FormsModule, InputOtp],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppOtpComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-otp.component.scss',
  template: `
    <p-inputotp
      [integerOnly]="integerOnly()"
      [length]="length()"
      [disabled]="isInteractionBlocked()"
      [readonly]="readonly()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
    />
  `,
})
export class AppOtpComponent extends AppFormControlBase<string> {
  readonly length = input(6);
  readonly integerOnly = input(true);
}
