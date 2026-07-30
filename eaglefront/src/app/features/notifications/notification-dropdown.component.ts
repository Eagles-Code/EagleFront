import { ToastService } from '../../core/ui/toast.service';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { resolveApiError } from '../../core/api/resolve-api-error.util';
import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { NotificationEventsService } from '../../core/notifications/notification-events.service';
import { openNotification } from '../../core/notifications/notification-open.util';
import { formatNotificationRelativeTime } from '../../core/notifications/notification-time.util';
import { notificationPerformedByLabel } from '../../core/notifications/notification-performed-by.util';
import { notificationRouteFor } from '../../core/notifications/notification-reference.util';
import {
  NotificationsService,
  type UserNotificationDto,
} from '../../core/notifications/notifications.service';

@Component({
  selector: 'app-notification-dropdown',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './notification-dropdown.component.html',
  styleUrl: './notification-dropdown.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'notif-dropdown-host',
    '(document:keydown.escape)': 'onEscape()',
    '(document:click)': 'onDocumentClick($event)',
  },
})
export class NotificationDropdownComponent {
  private readonly toast = inject(ToastService);
  private readonly api = inject(NotificationsService);
  private readonly events = inject(NotificationEventsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly i18n = inject(I18nService);

  readonly open = input.required<boolean>();
  readonly closed = output<void>();

  protected readonly lang = this.i18n.lang;
  protected readonly loading = signal(false);
  protected readonly items = signal<UserNotificationDto[]>([]);
  protected readonly actionBusy = signal(false);

  constructor() {
    effect(() => {
      if (this.open()) {
        this.load();
      }
    });

    this.events.notificationReceived$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (this.open()) {
          this.load();
        }
      });
  }

  protected onEscape(): void {
    if (this.open()) {
      this.closed.emit();
    }
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.open()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && !this.host.nativeElement.contains(target)) {
      this.closed.emit();
    }
  }

  private load(): void {
    this.loading.set(true);
    this.api
      .getTop()
      .pipe(finalize(() => this.loading.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => this.items.set(rows),
        error: (err) => this.toast.error(resolveApiError(err, this.i18n)),
      });
  }

  protected titleFor(n: UserNotificationDto): string {
    return this.lang() === 'en' ? n.titleEn : n.titleAr;
  }

  protected messageFor(n: UserNotificationDto): string {
    return this.lang() === 'en' ? (n.messageEn ?? '') : (n.messageAr ?? '');
  }

  protected timeFor(n: UserNotificationDto): string {
    return formatNotificationRelativeTime(n.createdAt, this.lang());
  }

  protected performedByFor(n: UserNotificationDto): string {
    return notificationPerformedByLabel(
      this.lang(),
      n,
      this.i18n.translate('notifications.systemActor'),
    );
  }

  protected linkFor(n: UserNotificationDto): string[] | null {
    return notificationRouteFor(n);
  }

  protected markAllRead(): void {
    if (this.actionBusy()) {
      return;
    }
    this.actionBusy.set(true);
    this.api
      .markAllRead()
      .pipe(finalize(() => this.actionBusy.set(false)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (err) => this.toast.error(resolveApiError(err, this.i18n)),
      });
  }

  protected onItemOpen(n: UserNotificationDto): void {
    openNotification(n, {
      router: this.router,
      markRead: (publicId) => this.api.markRead(publicId),
    }, {
      onMarkedRead: () => {
        this.items.update((rows) =>
          rows.map((r) => (r.publicId === n.publicId ? { ...r, isRead: true } : r)),
        );
      },
    });
    this.closed.emit();
  }
}
