import { Injectable, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import * as signalR from '@microsoft/signalr';
import { environment } from '../../../environments/environment';
import { TokenStore } from '../auth/token-store.service';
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

    this.connection.on('notificationReceived', () => {
      this.notifications.refreshUnreadCount().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    });

    void this.connection.start().catch(() => undefined);
    this.notifications.refreshUnreadCount().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  disconnect(): void {
    void this.connection?.stop();
    this.connection = null;
  }
}
