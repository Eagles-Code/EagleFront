import { Injectable, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import * as signalR from '@microsoft/signalr';
import { environment } from '../../../environments/environment';
import { TokenStore } from '../auth/token-store.service';
import { I18nService } from '../i18n/i18n.service';
import { ToastService } from '../ui/toast.service';
import {
  NotificationEventsService,
  type NotificationReceivedPayload,
} from './notification-events.service';
import { notificationPerformedByLabel } from './notification-performed-by.util';
import { NotificationSoundService } from './notification-sound.service';
import { NotificationsService } from './notifications.service';

/**
 * Real-time notification hub.
 * Uses Long Polling so the JWT travels in the Authorization header (not the URL).
 * WebSockets append `access_token` to the query string, which exceeds Kestrel's
 * request-line limit (HTTP 414) for tokens that embed many permission claims.
 */
@Injectable({ providedIn: 'root' })
export class NotificationHubService {
  private readonly tokenStore = inject(TokenStore);
  private readonly notifications = inject(NotificationsService);
  private readonly events = inject(NotificationEventsService);
  private readonly toast = inject(ToastService);
  private readonly sound = inject(NotificationSoundService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private connection: signalR.HubConnection | null = null;

  connect(): void {
    const token = this.tokenStore.getAccessToken();
    if (!token || this.connection) {
      return;
    }

    const base = environment.apiBaseUrl.replace(/\/$/, '');
    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(`${base}/hubs/notifications`, {
        accessTokenFactory: () => this.tokenStore.getAccessToken() ?? '',
        transport: signalR.HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect()
      .build();

    this.connection.on('notificationReceived', (payload: unknown) => {
      const normalized = this.normalizePayload(payload);
      this.notifications.refreshUnreadCount().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
      this.events.emitReceived(normalized);
      this.sound.play();
      if (normalized) {
        const title = this.i18n.lang() === 'en' ? normalized.titleEn : normalized.titleAr;
        const performer = notificationPerformedByLabel(
          this.i18n.lang(),
          normalized,
          this.i18n.translate('notifications.systemActor'),
        );
        const body = performer
          ? `${this.i18n.translate('notifications.performedBy')}: ${performer}`
          : undefined;
        this.toast.show(title, body);
      }
    });

    void this.connection.start().catch(() => undefined);
    this.notifications.refreshUnreadCount().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  disconnect(): void {
    void this.connection?.stop();
    this.connection = null;
  }

  private normalizePayload(raw: unknown): NotificationReceivedPayload | undefined {
    if (!raw || typeof raw !== 'object') {
      return undefined;
    }
    const o = raw as Record<string, unknown>;
    const publicId = String(o['publicId'] ?? o['PublicId'] ?? '');
    if (!publicId) {
      return undefined;
    }
    return {
      publicId,
      type: Number(o['type'] ?? o['Type'] ?? 0),
      titleAr: String(o['titleAr'] ?? o['TitleAr'] ?? ''),
      titleEn: String(o['titleEn'] ?? o['TitleEn'] ?? ''),
      messageAr: (o['messageAr'] ?? o['MessageAr']) as string | null | undefined,
      messageEn: (o['messageEn'] ?? o['MessageEn']) as string | null | undefined,
      performedByUserId: (o['performedByUserId'] ?? o['PerformedByUserId']) as number | null | undefined,
      performedByUserName: (o['performedByUserName'] ?? o['PerformedByUserName']) as string | null | undefined,
      performedByUserNameAr: (o['performedByUserNameAr'] ?? o['PerformedByUserNameAr']) as
        | string
        | null
        | undefined,
      performedByUserNameEn: (o['performedByUserNameEn'] ?? o['PerformedByUserNameEn']) as
        | string
        | null
        | undefined,
      createdAt: (o['createdAt'] ?? o['CreatedAt']) as string | null | undefined,
    };
  }
}
