import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  template: `
    <div class="app-empty-state" role="status">
      <div class="app-empty-state__icon">
        <ng-content select="[emptyIcon]" />
      </div>

      <h3 class="app-empty-state__title">{{ title() }}</h3>

      @if (description()) {
        <p class="app-empty-state__description">{{ description() }}</p>
      }

      <div class="app-empty-state__actions">
        <ng-content select="[emptyActions]" />
      </div>
    </div>
  `,
  styleUrl: './app-empty-state.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppEmptyStateComponent {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
}
