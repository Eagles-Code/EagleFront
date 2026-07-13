import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Checkbox } from 'primeng/checkbox';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-checkbox',
  standalone: true,
  imports: [FormsModule, Checkbox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppCheckboxComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-checkbox.component.scss',
  template: `
    <div class="app-checkbox">
      <p-checkbox
        [inputId]="inputId() ?? undefined"
        [binary]="true"
        [disabled]="isInteractionBlocked()"
        [readonly]="readonly()"
        [invalid]="isInvalid()"
        [ngModel]="value()"
        (ngModelChange)="onValueChange($event)"
        (onBlur)="markTouched()"
      />
      @if (label(); as text) {
        <label class="app-checkbox__label" [attr.for]="inputId()">{{ text }}</label>
      }
    </div>
  `,
})
export class AppCheckboxComponent extends AppFormControlBase<boolean> {
  readonly label = input<string | null>(null);
}
