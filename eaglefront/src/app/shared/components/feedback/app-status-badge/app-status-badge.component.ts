import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Badge } from 'primeng/badge';
import type { AppSeverity } from '../../_base/models';

type BadgeSeverity = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast' | null | undefined;

@Component({
  selector: 'app-status-badge',
  imports: [Badge],
  template: `
    <p-badge
      [value]="label() ?? ''"
      [severity]="badgeSeverity()"
      [size]="size()"
    />
  `,
  styleUrl: './app-status-badge.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppStatusBadgeComponent {
  readonly label = input<string | null>(null);
  readonly severity = input<AppSeverity | undefined>(undefined);
  readonly size = input<'small' | 'large' | 'xlarge' | undefined>(undefined);

  protected readonly badgeSeverity = computed((): BadgeSeverity => {
    const value = this.severity();

    if (!value || value === 'primary') {
      return undefined;
    }

    return value;
  });
}
