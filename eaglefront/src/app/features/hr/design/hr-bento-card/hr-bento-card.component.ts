import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type HrBentoVariant = 'payroll-primary' | 'payroll-pending' | 'payroll-done' | 'enterprise-loan' | 'enterprise-mission' | 'enterprise-overtime' | 'enterprise-permission' | 'net-highlight' | 'leave' | 'attendance';

@Component({
  selector: 'app-hr-bento-card',
  templateUrl: './hr-bento-card.component.html',
  styleUrl: './hr-bento-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HrBentoCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly icon = input('insights');
  readonly variant = input<HrBentoVariant>('payroll-primary');
  readonly suffix = input('');
  readonly subtitle = input('');
  readonly decorativeIcon = input(true);
}
