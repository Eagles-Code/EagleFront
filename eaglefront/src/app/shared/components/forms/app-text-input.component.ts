import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputText } from 'primeng/inputtext';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { AppAdornmentComponent } from './app-adornment.component';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-text-input',
  standalone: true,
  imports: [FormsModule, InputText, AppAdornmentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppTextInputComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-text-input.component.scss',
  template: `
    <app-adornment [prefixIcon]="prefixIcon()" [suffixIcon]="suffixIcon()">
      <ng-content select="[adornmentPrefix]" />
      <input
        pInputText
        class="app-text-input"
        [type]="type()"
        [id]="inputId() ?? undefined"
        [attr.name]="name()"
        [placeholder]="placeholder()"
        [attr.autocomplete]="autocomplete() ?? undefined"
        [attr.aria-label]="ariaLabel() ?? undefined"
        [attr.maxlength]="maxLength() ?? null"
        [disabled]="isInteractionBlocked()"
        [readonly]="readonly()"
        [ngModel]="value()"
        (ngModelChange)="onValueChange($event)"
        (blur)="markTouched()"
      />
      <ng-content select="[adornmentSuffix]" />
    </app-adornment>
  `,
})
export class AppTextInputComponent extends AppFormControlBase<string> {
  readonly type = input<'text' | 'search' | 'url' | 'tel' | 'email'>('text');
  readonly maxLength = input<number | null>(null);
  readonly prefixIcon = input<string | null>(null);
  readonly suffixIcon = input<string | null>(null);
}
