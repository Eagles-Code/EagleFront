import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AppSkeletonComponent } from '../../feedback/app-skeleton/app-skeleton.component';
import type { AppSeverity } from '../../_base/models';

@Component({
  selector: 'app-statistic-card',
  imports: [AppSkeletonComponent],
  template: `
    <article
      class="app-statistic-card"
      [class.app-statistic-card--loading]="loading()"
      [attr.data-severity]="severity() ?? null"
    >
      <div class="app-statistic-card__header">
        <div class="app-statistic-card__icon">
          <ng-content select="[statIcon]" />
        </div>
        <span class="app-statistic-card__label">{{ label() }}</span>
      </div>

      @if (loading()) {
        <app-skeleton width="40%" height="1.75rem" />
      } @else {
        <div class="app-statistic-card__value">{{ value() }}</div>
      }

      @if (hint()) {
        <p class="app-statistic-card__hint">{{ hint() }}</p>
      }
    </article>
  `,
  styleUrl: './app-statistic-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.aria-busy]': 'loading() ? true : null',
    '[attr.data-loading]': 'loading() ? true : null',
  },
})
export class AppStatisticCardComponent {
  readonly label = input('');
  readonly value = input<string | number>('');
  readonly hint = input<string | null>(null);
  readonly loading = input(false);
  readonly severity = input<AppSeverity | undefined>(undefined);
}
