import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-label',
  template: `
    <label class="app-label" [attr.for]="htmlFor()">
      @if (text(); as labelText) {
        {{ labelText }}
      } @else {
        <ng-content />
      }
      @if (required()) {
        <span class="app-label__required" aria-hidden="true">*</span>
      }
    </label>
  `,
  styleUrl: './app-label.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppLabelComponent {
  readonly htmlFor = input<string | null>(null, { alias: 'for' });
  readonly required = input(false);
  readonly text = input<string | null>(null);
}
