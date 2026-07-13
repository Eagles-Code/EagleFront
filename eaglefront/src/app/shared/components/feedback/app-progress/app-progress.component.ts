import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ProgressBar } from 'primeng/progressbar';

@Component({
  selector: 'app-progress',
  imports: [ProgressBar],
  template: `
    <p-progressbar
      [value]="value()"
      [mode]="mode()"
      [showValue]="showValue()"
    />
  `,
  styleUrl: './app-progress.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppProgressComponent {
  readonly value = input(0);
  readonly mode = input<'determinate' | 'indeterminate'>('determinate');
  readonly showValue = input(true);
}
