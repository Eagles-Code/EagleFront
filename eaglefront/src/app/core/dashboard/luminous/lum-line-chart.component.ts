import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { lumLineChartAreaPoints, lumLineChartPoints, type LumChartBar } from './lum-chart.util';

@Component({
  selector: 'app-lum-line-chart',
  template: `
    <div class="lum-line-chart" role="img" [attr.aria-label]="ariaLabel()">
      <svg class="lum-line-chart__svg-wrap" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient [attr.id]="gradientId()" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--color-primary)" stop-opacity="0.35" />
            <stop offset="100%" stop-color="var(--color-primary)" stop-opacity="0" />
          </linearGradient>
        </defs>
        <path class="lum-line-chart__area" [attr.d]="areaPath()" [attr.fill]="'url(#' + gradientId() + ')'" />
        <path class="lum-line-chart__line" [attr.d]="linePath()" />
      </svg>
      @if (showLabels()) {
        <div class="lum-line-chart__labels">
          @for (bar of bars(); track $index) {
            <span>{{ bar.label }}</span>
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LumLineChartComponent {
  private static nextId = 0;
  readonly instanceId = `lumChartFill-${++LumLineChartComponent.nextId}`;

  readonly bars = input.required<LumChartBar[]>();
  readonly ariaLabel = input<string>('');
  readonly showLabels = input(true);

  readonly gradientId = computed(() => this.instanceId);
  readonly linePath = computed(() => lumLineChartPoints(this.bars()));
  readonly areaPath = computed(() => lumLineChartAreaPoints(this.bars()));
}
