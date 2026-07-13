import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-section',
  template: `
    <section class="app-section">
      @if (title() || description()) {
        <header class="app-section__header">
          @if (title()) {
            <h2 class="app-section__title">{{ title() }}</h2>
          }
          @if (description()) {
            <p class="app-section__description">{{ description() }}</p>
          }
        </header>
      }

      <div class="app-section__content">
        <ng-content />
      </div>
    </section>
  `,
  styleUrl: './app-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-section-host',
  },
})
export class AppSectionComponent {
  readonly title = input<string | null>(null);
  readonly description = input<string | null>(null);
}
