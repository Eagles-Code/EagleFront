import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Avatar } from 'primeng/avatar';

@Component({
  selector: 'app-avatar',
  imports: [Avatar],
  template: `
    <p-avatar
      [label]="label() ?? undefined"
      [image]="resolvedImage() ?? undefined"
      [size]="size()"
      [shape]="shape()"
      [icon]="icon() ?? undefined"
      [ariaLabel]="ariaLabel() ?? undefined"
    />
  `,
  styleUrl: './app-avatar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppAvatarComponent {
  readonly label = input<string | null>(null);
  readonly image = input<string | null>(null);
  readonly src = input<string | null>(null);
  readonly size = input<'normal' | 'large' | 'xlarge'>('normal');
  readonly shape = input<'circle' | 'square'>('circle');
  readonly icon = input<string | null>(null);
  readonly ariaLabel = input<string | null>(null);

  protected resolvedImage(): string | null {
    return this.image() ?? this.src();
  }
}
