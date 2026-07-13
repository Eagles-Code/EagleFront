import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-not-found',
  template: `
    <div class="app-not-found" role="status">
      <div class="app-not-found__icon" aria-hidden="true">
        <span class="material-symbols-outlined" translate="no">search_off</span>
      </div>

      <h3 class="app-not-found__title">{{ title() }}</h3>

      @if (message()) {
        <p class="app-not-found__message">{{ message() }}</p>
      }

      <div class="app-not-found__actions">
        <ng-content select="[notFoundActions]" />
      </div>
    </div>
  `,
  styleUrl: './app-not-found.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppNotFoundComponent {
  readonly title = input.required<string>();
  readonly message = input<string | null>(null);
}
