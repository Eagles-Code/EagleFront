import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RadioButton } from 'primeng/radiobutton';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

export interface AppRadioOption<T = unknown> {
  label: string;
  value: T;
  disabled?: boolean;
}

@Component({
  selector: 'app-radio-group',
  standalone: true,
  imports: [FormsModule, RadioButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppRadioGroupComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-radio-group.component.scss',
  template: `
    <div class="app-radio-group" role="radiogroup" [attr.aria-label]="ariaLabel() ?? undefined">
      @for (opt of options(); track $index) {
        <div class="app-radio-group__item">
          <p-radiobutton
            [inputId]="radioId(opt, $index)"
            [name]="name() || inputId() || 'app-radio'"
            [value]="opt.value"
            [disabled]="isInteractionBlocked() || !!opt.disabled"
            [ngModel]="value()"
            (ngModelChange)="onValueChange($event)"
          />
          <label class="app-radio-group__label" [attr.for]="radioId(opt, $index)">{{ opt.label }}</label>
        </div>
      }
    </div>
  `,
})
export class AppRadioGroupComponent extends AppFormControlBase<unknown> {
  readonly options = input<AppRadioOption[]>([]);

  protected radioId(opt: AppRadioOption, index: number): string {
    const base = this.inputId() || this.name() || 'app-radio';
    return `${base}-${index}`;
  }
}
