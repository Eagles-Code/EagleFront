import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-toggle',
  standalone: true,
  imports: [FormsModule, ToggleSwitch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppToggleComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-toggle.component.scss',
  template: `
    <div class="app-toggle">
      <p-toggleswitch
        [inputId]="inputId() ?? undefined"
        [disabled]="isInteractionBlocked()"
        [readonly]="readonly()"
        [invalid]="isInvalid()"
        [ngModel]="value()"
        (ngModelChange)="onValueChange($event)"
        (onChange)="markTouched()"
      />
      @if (label(); as text) {
        <label class="app-toggle__label" [attr.for]="inputId()">{{ text }}</label>
      }
    </div>
  `,
})
export class AppToggleComponent extends AppFormControlBase<boolean> {
  readonly label = input<string | null>(null);
}
