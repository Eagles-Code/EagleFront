import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { NotificationsService, type UserNotificationDto } from '../../core/notifications/notifications.service';

@Component({
  selector: 'app-notifications-center',
  imports: [RouterLink, TranslatePipe],
  template: `
    <div class="nc-page">
      <h1>{{ i18n.translate('shell.toolbar.notificationsAria') }}</h1>
      @if (loading()) {
        <p class="nc-muted">...</p>
      } @else if (errorMessage()) {
        <p class="nc-error" role="alert">{{ errorMessage() }}</p>
      } @else if (items().length === 0) {
        <p class="nc-muted">{{ i18n.translate('shell.toolbar.notificationsEmpty') }}</p>
      } @else {
        <ul class="nc-list">
          @for (n of items(); track n.publicId) {
            <li [class.nc-unread]="!n.isRead">
              <strong>{{ lang() === 'en' ? n.titleEn : n.titleAr }}</strong>
              <p>{{ lang() === 'en' ? (n.messageEn ?? '') : (n.messageAr ?? '') }}</p>
              @if (!n.isRead) {
                <button type="button" (click)="markRead(n)">{{ i18n.translate('common.save') }}</button>
              }
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: [
    `
      .nc-list { list-style: none; padding: 0; }
      .nc-unread { background: var(--surface-container-low, #f1f4f6); }
      .nc-error { color: var(--error, #b3261e); margin: 0; }
      .nc-muted { color: var(--on-surface-variant, #5f6368); margin: 0; }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsCenterComponent {
  protected readonly i18n = inject(I18nService);
  private readonly api = inject(NotificationsService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly lang = this.i18n.lang;
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly items = signal<UserNotificationDto[]>([]);

  constructor() {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.api
      .list(1, 50)
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => this.items.set(p.items ?? []),
        error: (err) => this.errorMessage.set(resolveApiError(err, this.i18n)),
      });
  }

  protected markRead(n: UserNotificationDto): void {
    this.api.markRead(n.publicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.items.update((rows) => rows.map((r) => (r.publicId === n.publicId ? { ...r, isRead: true } : r)));
      },
      error: (err) => this.errorMessage.set(resolveApiError(err, this.i18n)),
    });
  }
}
