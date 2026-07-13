import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { AppAdornmentComponent } from './app-adornment.component';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-phone-input',
  standalone: true,
  imports: [FormsModule, InputText, AppAdornmentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppPhoneInputComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-phone-input.component.scss',
  template: `
    <app-adornment [prefixIcon]="prefixIcon()" [suffixIcon]="suffixIcon()">
      @if (prefix()) {
        <span adornmentPrefix class="app-phone-input__prefix" aria-hidden="true">{{ prefix() }}</span>
      }
      <input
        pInputText
        type="tel"
        class="app-phone-input__field"
        [id]="inputId() ?? undefined"
        [attr.name]="name()"
        [placeholder]="placeholder()"
        [attr.autocomplete]="autocomplete() ?? 'tel'"
        [attr.aria-label]="ariaLabel() ?? undefined"
        [disabled]="isInteractionBlocked()"
        [readonly]="readonly()"
        [ngModel]="value()"
        (ngModelChange)="onValueChange($event)"
        (blur)="markTouched()"
      />
    </app-adornment>
  `,
})
export class AppPhoneInputComponent extends AppFormControlBase<string> {
  readonly prefix = input<string | null>(null);
  readonly prefixIcon = input<string | null>('pi pi-phone');
  readonly suffixIcon = input<string | null>(null);
}
