import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-no-permission',
  template: `
    <div class="app-no-permission" role="alert">
      <div class="app-no-permission__icon" aria-hidden="true">
        <span class="material-symbols-outlined" translate="no">lock</span>
      </div>

      <h3 class="app-no-permission__title">{{ title() }}</h3>

      @if (description()) {
        <p class="app-no-permission__description">{{ description() }}</p>
      }

      <div class="app-no-permission__actions">
        <ng-content select="[noPermissionActions]" />
      </div>
    </div>
  `,
  styleUrl: './app-no-permission.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppNoPermissionComponent {
  readonly title = input.required<string>();
  readonly description = input<string | null>(null);
}
