import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-page-header',
  template: `
    <header class="app-page-header">
      <div class="app-page-header__breadcrumb">
        <ng-content select="[pageBreadcrumb]" />
      </div>

      <div class="app-page-header__main">
        <div class="app-page-header__content">
          <h1 class="app-page-header__title">{{ title() }}</h1>
          @if (description()) {
            <p class="app-page-header__description">{{ description() }}</p>
          }
          <div class="app-page-header__extra">
            <ng-content />
          </div>
        </div>

        <div class="app-page-header__actions">
          <ng-content select="[pageActions]" />
        </div>
      </div>
    </header>
  `,
  styleUrl: './app-page-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'app-page-header-host',
  },
})
export class AppPageHeaderComponent {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
}
