import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Skeleton } from 'primeng/skeleton';

@Component({
  selector: 'app-skeleton',
  imports: [Skeleton],
  template: `
    <p-skeleton
      [width]="width()"
      [height]="height()"
      [shape]="shape()"
      [borderRadius]="borderRadius() ?? undefined"
      [animation]="animation() ? 'wave' : 'none'"
    />
  `,
  styleUrl: './app-skeleton.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppSkeletonComponent {
  readonly width = input<string>('100%');
  readonly height = input<string>('1rem');
  readonly shape = input<'rectangle' | 'circle'>('rectangle');
  readonly borderRadius = input<string | null>(null);
  readonly animation = input(true);
}
