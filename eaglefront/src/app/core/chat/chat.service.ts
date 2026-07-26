import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type { ChatContact, ChatMessage } from './chat.model';
import {
  normalizeChatMessage,
  normalizeConversationPublicId,
  normalizePagedChatContacts,
  normalizePagedChatMessages,
} from './chat-dto-normalize';

export interface ChatContactsQuery {
  pageNumber?: number;
  pageSize?: number;
  search?: string;
}

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly http = inject(HttpClient);
  readonly unreadCount = signal(0);

  listContacts(query: ChatContactsQuery = {}): Observable<PagedResult<ChatContact>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber ?? 1))
      .set('PageSize', String(query.pageSize ?? 20));
    if (query.search?.trim()) {
      params = params.set('Search', query.search.trim());
    }
    return this.http.get<ApiResponse<unknown>>('chat/contacts', { params }).pipe(
      map((res) => normalizePagedChatContacts(unwrapApiResponse(res))),
    );
  }

  getOrCreateConversation(targetUserPublicId: string): Observable<string> {
    return this.http.post<ApiResponse<unknown>>('chat/conversations', {
      targetUserPublicId,
    }).pipe(
      map((res) => normalizeConversationPublicId(unwrapApiResponse(res))),
    );
  }

  listMessages(conversationPublicId: string, pageNumber = 1, pageSize = 50): Observable<PagedResult<ChatMessage>> {
    const params = new HttpParams()
      .set('PageNumber', String(pageNumber))
      .set('PageSize', String(pageSize));
    return this.http
      .get<ApiResponse<unknown>>(`chat/conversations/${conversationPublicId}/messages`, { params })
      .pipe(map((res) => normalizePagedChatMessages(unwrapApiResponse(res))));
  }

  sendMessage(conversationPublicId: string, body: string): Observable<ChatMessage> {
    return this.http
      .post<ApiResponse<unknown>>(`chat/conversations/${conversationPublicId}/messages`, { body })
      .pipe(map((res) => normalizeChatMessage(unwrapApiResponse(res))));
  }

  markRead(conversationPublicId: string): Observable<void> {
    return this.http.put<unknown>(`chat/conversations/${conversationPublicId}/read`, {}).pipe(
      map(() => undefined),
      tap(() => this.refreshUnreadCount().subscribe()),
    );
  }

  refreshUnreadCount(): Observable<number> {
    return this.http.get<ApiResponse<number>>('chat/unread-count').pipe(
      map((res) => unwrapApiResponse(res) ?? 0),
      tap((n) => this.unreadCount.set(n)),
      catchError(() => {
        this.unreadCount.set(0);
        return of(0);
      }),
    );
  }
}
