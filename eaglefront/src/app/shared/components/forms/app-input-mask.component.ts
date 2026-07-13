import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputMask } from 'primeng/inputmask';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { AppAdornmentComponent } from './app-adornment.component';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-input-mask',
  standalone: true,
  imports: [FormsModule, InputMask, AppAdornmentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppInputMaskComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-input-mask.component.scss',
  template: `
    <app-adornment [prefixIcon]="prefixIcon()" [suffixIcon]="suffixIcon()">
      <p-inputmask
        [inputId]="inputId() ?? undefined"
        [mask]="mask()"
        [placeholder]="placeholder()"
        [slotChar]="slotChar()"
        [autoClear]="autoClear()"
        [unmask]="unmask()"
        [disabled]="isInteractionBlocked()"
        [readonly]="readonly()"
        [invalid]="isInvalid()"
        [ngModel]="value()"
        (ngModelChange)="onValueChange($event)"
        (onBlur)="markTouched()"
      />
    </app-adornment>
  `,
})
export class AppInputMaskComponent extends AppFormControlBase<string> {
  readonly mask = input.required<string>();
  readonly slotChar = input('_');
  readonly autoClear = input(true);
  readonly unmask = input(false);
  readonly prefixIcon = input<string | null>(null);
  readonly suffixIcon = input<string | null>(null);
}
