import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { TokenStore } from '../auth/token-store.service';
import { I18nService } from '../i18n/i18n.service';
import type { AiStreamHandlers } from './ai-assistant.model';

@Injectable({ providedIn: 'root' })
export class AiAssistantStreamService {
  private readonly tokenStore = inject(TokenStore);
  private readonly i18n = inject(I18nService);

  async streamMessage(
    conversationPublicId: string,
    message: string,
    handlers: AiStreamHandlers,
    signal?: AbortSignal,
  ): Promise<void> {
    const base = environment.apiBaseUrl.replace(/\/$/, '');
    const url = `${base}/api/ai/conversations/${conversationPublicId}/stream`;
    const token = this.tokenStore.getAccessToken();

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Accept-Language': this.i18n.lang() === 'ar' ? 'ar-EG' : 'en',
        },
        body: JSON.stringify({ message }),
        signal,
      });

      if (!response.ok) {
        handlers.onError?.(`HTTP ${response.status}`);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        handlers.onError?.('No response body');
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const part of parts) {
          this.parseSseBlock(part, handlers);
        }
      }

      if (buffer.trim()) {
        this.parseSseBlock(buffer, handlers);
      }
    } catch (error) {
      if (signal?.aborted) {
        return;
      }

      handlers.onError?.('Stream failed');
    }
  }

  private parseSseBlock(block: string, handlers: AiStreamHandlers): void {
    let eventType = 'message';
    let data = '';

    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) {
        eventType = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        data = line.slice(5).trim();
      }
    }

    if (!data) {
      return;
    }

    try {
      const payload = JSON.parse(data) as Record<string, unknown>;
      switch (eventType) {
        case 'token':
          if (typeof payload['text'] === 'string') {
            handlers.onToken?.(payload['text']);
          }
          break;
        case 'tool_start':
          if (typeof payload['tool'] === 'string') {
            handlers.onToolStart?.(payload['tool']);
          }
          break;
        case 'tool_end':
          if (typeof payload['tool'] === 'string') {
            handlers.onToolEnd?.(payload['tool']);
          }
          break;
        case 'navigate':
          if (typeof payload['path'] === 'string') {
            handlers.onNavigate?.({
              path: payload['path'],
              labelAr: typeof payload['labelAr'] === 'string' ? payload['labelAr'] : null,
              labelEn: typeof payload['labelEn'] === 'string' ? payload['labelEn'] : null,
            });
          }
          break;
        case 'done':
          handlers.onDone?.();
          break;
        case 'error':
          handlers.onError?.(typeof payload['message'] === 'string' ? payload['message'] : 'Stream error');
          break;
      }
    } catch {
      // ignore malformed SSE chunks
    }
  }
}
