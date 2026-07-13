import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Password } from 'primeng/password';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-password',
  standalone: true,
  imports: [FormsModule, Password],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppPasswordComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-password.component.scss',
  template: `
    <p-password
      [inputId]="inputId() ?? undefined"
      [placeholder]="placeholder()"
      [attr.aria-label]="ariaLabel() ?? undefined"
      [feedback]="feedback()"
      [toggleMask]="toggleMask()"
      [disabled]="isInteractionBlocked()"
      [invalid]="isInvalid()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
      (onBlur)="markTouched()"
    />
  `,
})
export class AppPasswordComponent extends AppFormControlBase<string> {
  readonly feedback = input(false);
  readonly toggleMask = input(true);
}
