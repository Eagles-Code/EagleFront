import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { LumKpiTone } from './lum-chart.util';

@Component({
  selector: 'app-lum-kpi-card',
  template: `
    <article class="lum-kpi-card lum-kpi-card--{{ tone() }}">
      @if (icon()) {
        <span class="material-symbols-outlined lum-kpi-card__icon" translate="no">{{ icon() }}</span>
      }
      <div class="lum-kpi-card__body">
        <div class="lum-kpi-card__head">
          <p class="lum-kpi-card__label">{{ label() }}</p>
          @if (badge()) {
            <span
              class="lum-kpi-card__badge"
              [class.lum-kpi-card__badge--up]="badgeTone() === 'up'"
              [class.lum-kpi-card__badge--down]="badgeTone() === 'down'"
              >{{ badge() }}</span
            >
          }
        </div>
        <p class="lum-kpi-card__value">{{ value() }}</p>
        @if (hint()) {
          <p class="lum-kpi-card__hint">{{ hint() }}</p>
        }
      </div>
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LumKpiCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly icon = input<string>('insights');
  readonly hint = input<string | null>(null);
  readonly badge = input<string | null>(null);
  readonly badgeTone = input<'up' | 'down' | null>(null);
  readonly tone = input<LumKpiTone>('purple');
}
