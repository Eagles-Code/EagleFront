import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-info-card',
  template: `
    <article class="app-info-card">
      <header class="app-info-card__header">
        <div class="app-info-card__icon">
          <ng-content select="[infoIcon]" />
        </div>
        <h3 class="app-info-card__title">{{ title() }}</h3>
        <div class="app-info-card__actions">
          <ng-content select="[infoActions]" />
        </div>
      </header>

      <div class="app-info-card__body">
        @if (body()) {
          <p class="app-info-card__text">{{ body() }}</p>
        }
        <ng-content />
      </div>
    </article>
  `,
  styleUrl: './app-info-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppInfoCardComponent {
  readonly title = input('');
  readonly body = input<string | null>(null);
}
