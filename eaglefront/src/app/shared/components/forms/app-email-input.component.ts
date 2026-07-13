import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { AppAdornmentComponent } from './app-adornment.component';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-email-input',
  standalone: true,
  imports: [FormsModule, InputText, AppAdornmentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppEmailInputComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-email-input.component.scss',
  template: `
    <app-adornment [prefixIcon]="prefixIcon()" [suffixIcon]="suffixIcon()">
      <input
        pInputText
        type="email"
        class="app-email-input"
        [id]="inputId() ?? undefined"
        [attr.name]="name()"
        [placeholder]="placeholder()"
        [attr.autocomplete]="autocomplete() ?? 'email'"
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
export class AppEmailInputComponent extends AppFormControlBase<string> {
  readonly prefixIcon = input<string | null>('pi pi-envelope');
  readonly suffixIcon = input<string | null>(null);
}
