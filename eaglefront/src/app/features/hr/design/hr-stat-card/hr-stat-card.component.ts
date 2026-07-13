import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-hr-stat-card',
  templateUrl: './hr-stat-card.component.html',
  styleUrl: './hr-stat-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrStatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly icon = input<string>('insights');
  readonly tone = input<'default' | 'primary' | 'success' | 'warning'>('default');
}
