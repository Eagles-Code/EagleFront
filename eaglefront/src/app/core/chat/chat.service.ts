import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type { ChatContact, ChatConversation, ChatConversationStatus, ChatMessage } from './chat.model';
import {
  normalizeChatMessage,
  normalizeChatConversation,
  normalizeConversationPublicId,
  normalizePagedChatContacts,
  normalizePagedChatConversations,
  normalizePagedChatMessages,
} from './chat-dto-normalize';

export interface ChatContactsQuery {
  pageNumber?: number;
  pageSize?: number;
  search?: string;
}

export interface ChatConversationsQuery {
  pageNumber?: number;
  pageSize?: number;
  status?: ChatConversationStatus;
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

  listConversations(query: ChatConversationsQuery = {}): Observable<PagedResult<ChatConversation>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber ?? 1))
      .set('PageSize', String(query.pageSize ?? 20));
    if (query.status && query.status !== 'All') {
      params = params.set('status', query.status);
    }
    return this.http.get<ApiResponse<unknown>>('chat/conversations', { params }).pipe(
      map((res) => normalizePagedChatConversations(unwrapApiResponse(res))),
    );
  }

  topConversations(): Observable<ChatConversation[]> {
    return this.http.get<ApiResponse<unknown>>('chat/conversations/top').pipe(
      map((res) => {
        const raw = unwrapApiResponse(res);
        return Array.isArray(raw) ? raw.map(normalizeChatConversation) : [];
      }),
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

  markAllRead(): Observable<void> {
    return this.http.put<unknown>('chat/conversations/read-all', {}).pipe(
      map(() => undefined),
      tap(() => this.refreshUnreadCount().subscribe()),
    );
  }

  deleteConversation(conversationPublicId: string): Observable<void> {
    return this.http.delete<unknown>(`chat/conversations/${conversationPublicId}`).pipe(
      map(() => undefined),
      tap(() => this.refreshUnreadCount().subscribe()),
    );
  }

  deleteAllConversations(): Observable<void> {
    return this.http.delete<unknown>('chat/conversations/delete-all').pipe(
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
