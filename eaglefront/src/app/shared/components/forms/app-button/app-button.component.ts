import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { Button, ButtonDirective } from 'primeng/button';
import { AppControlBase } from '../../_base/app-control.base';
import type { AppButtonSeverity, AppButtonVariant } from '../../_base/models';

@Component({
  selector: 'app-button',
  imports: [Button, ButtonDirective],
  template: `
    @if (variant() === 'link') {
      <p-button
        [type]="type()"
        [label]="label() ?? ''"
        [icon]="icon() ?? ''"
        [iconPos]="iconPos()"
        [severity]="severity()"
        [size]="size()"
        [fluid]="fluid()"
        [loading]="loading()"
        [disabled]="disabled() || loading()"
        [link]="true"
        [attr.id]="inputId()"
        [ariaLabel]="ariaLabel() ?? undefined"
        (onClick)="handleClick($event)"
      />
    } @else {
      <button
        type="{{ type() }}"
        pButton
        [label]="label() ?? ''"
        [icon]="icon() ?? ''"
        [iconPos]="iconPos()"
        [severity]="severity()"
        [size]="size()"
        [fluid]="fluid()"
        [loading]="loading()"
        [disabled]="disabled() || loading()"
        [outlined]="variant() === 'outlined'"
        [text]="variant() === 'text'"
        [attr.id]="inputId()"
        [attr.aria-label]="ariaLabel()"
        (click)="handleClick($event)"
      ></button>
    }
  `,
  styleUrl: './app-button.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.aria-busy]': 'loading() ? true : null',
    '[attr.aria-disabled]': 'disabled() || loading() ? true : null',
    '[attr.data-loading]': 'loading() ? true : null',
    '[class.app-control--disabled]': 'disabled()',
    '[class.app-control--loading]': 'loading()',
  },
})
export class AppButtonComponent extends AppControlBase {
  readonly label = input<string | null>(null);
  readonly icon = input<string | null>(null);
  readonly iconPos = input<'left' | 'right'>('left');
  readonly variant = input<AppButtonVariant>('solid');
  readonly severity = input<AppButtonSeverity | undefined>(undefined);
  readonly size = input<'small' | 'large' | undefined>(undefined);
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  readonly fluid = input(false);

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
