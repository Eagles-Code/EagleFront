import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Textarea } from 'primeng/textarea';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-textarea',
  standalone: true,
  imports: [FormsModule, Textarea],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppTextareaComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-textarea.component.scss',
  template: `
    <textarea
      pTextarea
      class="app-textarea"
      [id]="inputId() ?? undefined"
      [attr.name]="name()"
      [placeholder]="placeholder()"
      [attr.autocomplete]="autocomplete() ?? undefined"
      [attr.aria-label]="ariaLabel() ?? undefined"
      [attr.maxlength]="maxLength() ?? null"
      [rows]="rows()"
      [autoResize]="autoResize()"
      [disabled]="isInteractionBlocked()"
      [readonly]="readonly()"
      [invalid]="isInvalid()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
      (blur)="markTouched()"
    ></textarea>
  `,
})
export class AppTextareaComponent extends AppFormControlBase<string> {
  readonly rows = input(3);
  readonly maxLength = input<number | null>(null);
  readonly autoResize = input(false);
}
