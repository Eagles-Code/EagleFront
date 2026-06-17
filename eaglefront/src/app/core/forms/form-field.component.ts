import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { TranslatePipe } from '../i18n/translate.pipe';
import { FormFieldFooterComponent } from './form-field-footer.component';

@Component({
  selector: 'app-form-field',
  standalone: true,
  imports: [TranslatePipe, FormFieldFooterComponent],
  template: `
    <div class="app-field">
      @if (label(); as labelKey) {
        <label class="app-field__label" [attr.for]="inputId()">
          {{ labelKey | translate: labelParams() }}
          @if (required()) {
            <span class="app-field__required" aria-hidden="true">*</span>
          }
        </label>
      }
      <ng-content />
      <app-form-field-footer
        [control]="control()"
        [maxLength]="maxLength()"
        [errorKeys]="errorKeys()"
        [hint]="hint()"
        [hintText]="hintText()"
        [forceShow]="forceShow()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormFieldComponent {
  readonly control = input.required<AbstractControl | null>();
  readonly label = input<string | null>(null);
  readonly labelParams = input<Record<string, string | number>>({});
  readonly inputId = input<string | null>(null);
  readonly required = input(false);
  readonly maxLength = input<number | null>(null);
  readonly errorKeys = input<Record<string, string>>({});
  readonly hint = input<string | null>(null);
  readonly hintText = input<string | null>(null);
  readonly forceShow = input(false);
}
