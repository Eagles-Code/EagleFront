import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-hr-page-header',
  templateUrl: './hr-page-header.component.html',
  styleUrl: './hr-page-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrPageHeaderComponent {
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly breadcrumb = input<string>('');
  readonly primaryLabel = input<string>('');
  readonly primaryDisabled = input(false);
  readonly primaryClick = output<void>();
}
