import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-lum-panel',
  template: `
    <section class="lum-panel">
      @if (title()) {
        <header class="lum-panel__head">
          <h3>{{ title() }}</h3>
          @if (actionLabel()) {
            <ng-content select="[lumPanelAction]" />
          }
        </header>
      }
      <ng-content />
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LumPanelComponent {
  readonly title = input<string | null>(null);
  readonly actionLabel = input<string | null>(null);
}
