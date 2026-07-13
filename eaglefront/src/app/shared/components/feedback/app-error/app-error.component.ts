import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Button } from 'primeng/button';

@Component({
  selector: 'app-error',
  imports: [Button],
  template: `
    <div class="app-error" role="alert">
      <div class="app-error__icon" aria-hidden="true">
        <span class="material-symbols-outlined" translate="no">error</span>
      </div>

      <h3 class="app-error__title">{{ title() }}</h3>

      @if (message()) {
        <p class="app-error__message">{{ message() }}</p>
      }

      <div class="app-error__actions">
        <p-button
          type="button"
          [label]="retryLabel()"
          icon="pi pi-refresh"
          [outlined]="true"
          (onClick)="handleRetry()"
        />
        <ng-content select="[actions]" />
      </div>
    </div>
  `,
  styleUrl: './app-error.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppErrorComponent {
  readonly title = input.required<string>();
  readonly message = input<string | null>(null);
  readonly retryLabel = input('Retry');

  readonly retry = output<void>();

  protected handleRetry(): void {
    this.retry.emit();
  }
}
