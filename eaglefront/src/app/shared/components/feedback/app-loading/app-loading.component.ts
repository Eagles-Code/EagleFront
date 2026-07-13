import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ProgressSpinner } from 'primeng/progressspinner';

@Component({
  selector: 'app-loading',
  imports: [ProgressSpinner],
  template: `
    <div
      class="app-loading"
      [class.app-loading--fullscreen]="fullscreen()"
      role="status"
      aria-live="polite"
      [attr.aria-busy]="true"
    >
      <p-progressspinner
        class="app-loading__spinner"
        strokeWidth="4"
        animationDuration="1s"
      />

      @if (message()) {
        <p class="app-loading__message">{{ message() }}</p>
      }
    </div>
  `,
  styleUrl: './app-loading.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.app-loading-host--fullscreen]': 'fullscreen()',
  },
})
export class AppLoadingComponent {
  readonly message = input<string | null>(null);
  readonly fullscreen = input(false);
}
