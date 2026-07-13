import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Chip } from 'primeng/chip';

@Component({
  selector: 'app-chip',
  imports: [Chip],
  template: `
    <p-chip
      [label]="label() ?? undefined"
      [icon]="icon() ?? undefined"
      [image]="image() ?? undefined"
      [removable]="removable()"
      [disabled]="disabled()"
      (onRemove)="handleRemove($event)"
    />
  `,
  styleUrl: './app-chip.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.aria-disabled]': 'disabled() ? true : null',
    '[class.app-control--disabled]': 'disabled()',
  },
})
export class AppChipComponent {
  readonly label = input<string | null>(null);
  readonly icon = input<string | null>(null);
  readonly image = input<string | null>(null);
  readonly removable = input(false);
  readonly disabled = input(false);

  readonly removed = output<void>();

  protected handleRemove(event: MouseEvent): void {
    if (this.disabled()) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    this.removed.emit();
  }
}
