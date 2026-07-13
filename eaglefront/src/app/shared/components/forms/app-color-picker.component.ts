import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ColorPicker } from 'primeng/colorpicker';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-color-picker',
  standalone: true,
  imports: [FormsModule, ColorPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppColorPickerComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-color-picker.component.scss',
  template: `
    <p-colorpicker
      [inputId]="inputId() ?? undefined"
      [format]="format()"
      [inline]="inline()"
      [disabled]="isInteractionBlocked()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
    />
  `,
})
export class AppColorPickerComponent extends AppFormControlBase<string> {
  readonly format = input<'hex' | 'rgb' | 'hsb'>('hex');
  readonly inline = input(false);
}
