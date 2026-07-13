import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-notification',
  template: `
    <article
      class="app-notification"
      [class.app-notification--read]="read()"
      [class.app-notification--unread]="!read()"
      (click)="handleAction()"
      (keydown.enter)="handleAction()"
      (keydown.space)="handleActionSpace($event)"
      tabindex="0"
      role="button"
    >
      <div class="app-notification__content">
        <h4 class="app-notification__title">{{ title() }}</h4>

        @if (body()) {
          <p class="app-notification__body">{{ body() }}</p>
        }

        @if (time()) {
          <time class="app-notification__time">{{ time() }}</time>
        }
      </div>

      <div class="app-notification__aside">
        <ng-content />
      </div>

      <button
        type="button"
        class="app-notification__dismiss"
        aria-label="Dismiss notification"
        (click)="handleDismiss($event)"
      >
        <span class="material-symbols-outlined" translate="no">close</span>
      </button>
    </article>
  `,
  styleUrl: './app-notification.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppNotificationComponent {
  readonly title = input.required<string>();
  readonly body = input<string | null>(null);
  readonly read = input(false);
  readonly time = input<string | null>(null);

  readonly action = output<void>();
  readonly dismiss = output<void>();

  protected handleAction(): void {
    this.action.emit();
  }

  protected handleActionSpace(event: Event): void {
    event.preventDefault();
    this.handleAction();
  }

  protected handleDismiss(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.dismiss.emit();
  }
}
