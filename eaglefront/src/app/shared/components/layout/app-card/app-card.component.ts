import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-card',
  template: `
    @if (title() || subtitle()) {
      <header class="app-card__header">
        <div class="app-card__heading">
          @if (title()) {
            <h3 class="app-card__title">{{ title() }}</h3>
          }
          @if (subtitle()) {
            <p class="app-card__subtitle">{{ subtitle() }}</p>
          }
        </div>
        <div class="app-card__header-slot">
          <ng-content select="[cardHeader]" />
        </div>
        <div class="app-card__actions">
          <ng-content select="[cardActions]" />
        </div>
      </header>
    } @else {
      <div class="app-card__header-slot app-card__header-slot--only">
        <ng-content select="[cardHeader]" />
      </div>
      <div class="app-card__actions app-card__actions--floating">
        <ng-content select="[cardActions]" />
      </div>
    }

    <div class="app-card__body">
      <ng-content />
    </div>

    <footer class="app-card__footer">
      <ng-content select="[cardFooter]" />
    </footer>
  `,
  styleUrl: './app-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-card',
    '[class.app-card--loading]': 'loading()',
    '[attr.data-loading]': 'loading() ? true : null',
    '[attr.aria-busy]': 'loading() ? true : null',
  },
})
export class AppCardComponent {
  readonly title = input<string | null>(null);
  readonly subtitle = input<string | null>(null);
  readonly loading = input(false);
}
