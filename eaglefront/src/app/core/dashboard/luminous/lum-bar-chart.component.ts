import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { lumBarHeightPercent, lumGroupedBarHeightPercent, type LumChartBar, type LumGroupedBar } from './lum-chart.util';

export type LumBarVariant = 'single' | 'grouped-a' | 'grouped-b' | 'grouped-c';

@Component({
  selector: 'app-lum-bar-chart',
  template: `
    <div class="lum-bar-chart" role="img" [attr.aria-label]="ariaLabel()">
      @if (groupedBars().length) {
        @for (bar of groupedBars(); track $index) {
          <div class="lum-bar-chart__col">
            <div class="lum-bar-chart__stack">
              @if (bar.values[0] != null) {
                <div
                  class="lum-bar-chart__bar lum-bar-chart__bar--a"
                  [style.height.%]="groupedHeight(bar.values[0])"
                ></div>
              }
              @if (bar.values[1] != null) {
                <div
                  class="lum-bar-chart__bar lum-bar-chart__bar--b"
                  [style.height.%]="groupedHeight(bar.values[1])"
                ></div>
              }
              @if (bar.values[2] != null) {
                <div
                  class="lum-bar-chart__bar lum-bar-chart__bar--c"
                  [style.height.%]="groupedHeight(bar.values[2])"
                ></div>
              }
            </div>
            <span class="lum-bar-chart__label">{{ bar.label }}</span>
          </div>
        }
      } @else {
        @for (bar of bars(); track $index) {
          <div class="lum-bar-chart__col">
            <div class="lum-bar-chart__stack">
              <div class="lum-bar-chart__bar lum-bar-chart__bar--b" [style.height.%]="barHeight(bar.value)"></div>
            </div>
            <span class="lum-bar-chart__label">{{ bar.label }}</span>
          </div>
        }
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LumBarChartComponent {
  readonly bars = input<LumChartBar[]>([]);
  readonly groupedBars = input<LumGroupedBar[]>([]);
  readonly ariaLabel = input<string>('');

  protected barHeight(value: number): number {
    return lumBarHeightPercent(this.bars(), value);
  }

  protected groupedHeight(value: number): number {
    return lumGroupedBarHeightPercent(this.groupedBars(), value);
  }
}
