import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Editor } from 'primeng/editor';
import { AppFormControlBase } from '../_base/app-form-control.base';
import { provideAppFormControl } from '../_base/provide-app-form-control';
import { APP_FORM_CONTROL_HOST } from './_form-control-host';

@Component({
  selector: 'app-editor',
  standalone: true,
  imports: [FormsModule, Editor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [provideAppFormControl(AppEditorComponent)],
  host: APP_FORM_CONTROL_HOST,
  styleUrl: './app-editor.component.scss',
  template: `
    <p-editor
      [style]="{ height: height() }"
      [placeholder]="placeholder()"
      [readonly]="readonly() || isInteractionBlocked()"
      [ngModel]="value()"
      (ngModelChange)="onValueChange($event)"
    >
      <ng-content />
    </p-editor>
  `,
})
export class AppEditorComponent extends AppFormControlBase<string> {
  readonly height = input('12rem');
}
