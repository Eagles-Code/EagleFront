import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { Button } from 'primeng/button';
import { AppControlBase } from '../../_base/app-control.base';
import type { AppButtonSeverity } from '../../_base/models';

@Component({
  selector: 'app-icon-button',
  imports: [Button],
  template: `
    <p-button
      type="button"
      [icon]="icon()"
      [severity]="severity()"
      [rounded]="rounded()"
      [loading]="loading()"
      [disabled]="disabled() || loading()"
      [attr.id]="inputId()"
      [ariaLabel]="buttonAriaLabel()"
      (onClick)="handleClick($event)"
    />
  `,
  styleUrl: './app-icon-button.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.aria-busy]': 'loading() ? true : null',
    '[attr.aria-disabled]': 'disabled() || loading() ? true : null',
    '[attr.data-loading]': 'loading() ? true : null',
    '[class.app-control--disabled]': 'disabled()',
    '[class.app-control--loading]': 'loading()',
  },
})
export class AppIconButtonComponent extends AppControlBase {
  readonly icon = input.required<string>();
  readonly buttonAriaLabel = input.required<string>({ alias: 'ariaLabel' });
  readonly severity = input<AppButtonSeverity | undefined>(undefined);
  readonly rounded = input(true);

  readonly clicked = output<void>();

  protected handleClick(event: MouseEvent): void {
    if (this.isInteractionBlocked()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    this.clicked.emit();
  }
}
