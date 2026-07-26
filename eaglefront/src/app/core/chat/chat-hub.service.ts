import { Injectable, inject, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import * as signalR from '@microsoft/signalr';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { TokenStore } from '../auth/token-store.service';
import { I18nService } from '../i18n/i18n.service';
import { ToastService } from '../ui/toast.service';
import type { ChatMessage, MessageReceivedPayload } from './chat.model';
import { ChatSoundService } from './chat-sound.service';
import { ChatStateService } from './chat-state.service';
import { ChatService } from './chat.service';

@Injectable({ providedIn: 'root' })
export class ChatHubService {
  private readonly tokenStore = inject(TokenStore);
  private readonly auth = inject(AuthService);
  private readonly chat = inject(ChatService);
  private readonly state = inject(ChatStateService);
  private readonly sound = inject(ChatSoundService);
  private readonly toast = inject(ToastService);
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
      .withUrl(`${base}/hubs/chat`, {
        accessTokenFactory: () => this.tokenStore.getAccessToken() ?? '',
        transport: signalR.HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect()
      .build();

    this.connection.on('presenceSnapshot', (payload: unknown) => {
      const ids = this.extractOnlineUserIds(payload);
      this.state.setPresenceSnapshot(ids);
    });

    this.connection.on('userOnline', (payload: unknown) => {
      const userId = this.extractUserId(payload);
      if (userId !== null) {
        this.state.markUserOnline(userId);
      }
    });

    this.connection.on('userOffline', (payload: unknown) => {
      const userId = this.extractUserId(payload);
      if (userId !== null) {
        this.state.markUserOffline(userId);
      }
    });

    this.connection.on('messageReceived', (payload: unknown) => {
      const normalized = this.normalizeMessagePayload(payload);
      if (!normalized) {
        return;
      }

      const message: ChatMessage = {
        publicId: normalized.messagePublicId,
        conversationPublicId: normalized.conversationPublicId,
        senderUserId: normalized.senderUserId,
        senderPublicId: normalized.senderPublicId,
        senderNameAr: normalized.senderNameAr,
        senderNameEn: normalized.senderNameEn,
        body: normalized.body,
        sentAt: normalized.sentAt,
        readAt: null,
      };

      const popup = this.state.findPopupByConversation(normalized.conversationPublicId);
      const currentUserId = this.auth.user()?.publicId;

      if (popup) {
        this.state.appendMessage(normalized.conversationPublicId, message);
        if (normalized.senderPublicId !== currentUserId) {
          this.chat.markRead(normalized.conversationPublicId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
        }
      } else if (normalized.senderPublicId !== currentUserId) {
        this.chat.refreshUnreadCount().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
        this.sound.play();
        const title =
          this.i18n.lang() === 'en' ? normalized.senderNameEn : normalized.senderNameAr;
        this.toast.show(title || this.i18n.translate('chat.newMessage'), normalized.body);
      } else {
        this.state.appendMessage(normalized.conversationPublicId, message);
      }
    });

    void this.connection.start().catch(() => undefined);
    this.chat.refreshUnreadCount().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  disconnect(): void {
    void this.connection?.stop();
    this.connection = null;
    this.state.setPresenceSnapshot([]);
  }

  private extractOnlineUserIds(raw: unknown): number[] {
    if (!raw || typeof raw !== 'object') {
      return [];
    }
    const o = raw as Record<string, unknown>;
    const ids = o['onlineUserIds'] ?? o['OnlineUserIds'];
    if (!Array.isArray(ids)) {
      return [];
    }
    return ids.map((id) => Number(id)).filter((id) => Number.isFinite(id));
  }

  private extractUserId(raw: unknown): number | null {
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    const o = raw as Record<string, unknown>;
    const v = o['userId'] ?? o['UserId'];
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : null;
  }

  private normalizeMessagePayload(raw: unknown): MessageReceivedPayload | undefined {
    if (!raw || typeof raw !== 'object') {
      return undefined;
    }
    const o = raw as Record<string, unknown>;
    const conversationPublicId = String(o['conversationPublicId'] ?? o['ConversationPublicId'] ?? '');
    const messagePublicId = String(o['messagePublicId'] ?? o['MessagePublicId'] ?? '');
    if (!conversationPublicId || !messagePublicId) {
      return undefined;
    }
    return {
      conversationPublicId,
      messagePublicId,
      senderUserId: Number(o['senderUserId'] ?? o['SenderUserId'] ?? 0),
      senderPublicId: String(o['senderPublicId'] ?? o['SenderPublicId'] ?? ''),
      senderNameAr: String(o['senderNameAr'] ?? o['SenderNameAr'] ?? ''),
      senderNameEn: String(o['senderNameEn'] ?? o['SenderNameEn'] ?? ''),
      body: String(o['body'] ?? o['Body'] ?? ''),
      sentAt: String(o['sentAt'] ?? o['SentAt'] ?? ''),
    };
  }
}
