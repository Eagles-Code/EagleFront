import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type { AiConversationSummary, AiMessage } from './ai-assistant.model';

@Injectable({ providedIn: 'root' })
export class AiAssistantService {
  private readonly http = inject(HttpClient);

  listConversations(pageNumber = 1, pageSize = 30): Observable<PagedResult<AiConversationSummary>> {
    const params = new HttpParams()
      .set('PageNumber', String(pageNumber))
      .set('PageSize', String(pageSize));
    return this.http.get<ApiResponse<PagedResult<AiConversationSummary>>>('ai/conversations', { params }).pipe(
      map((res) => unwrapApiResponse(res)),
    );
  }

  createConversation(title?: string): Observable<string> {
    return this.http.post<ApiResponse<{ publicId?: string; PublicId?: string }>>('ai/conversations', { title: title ?? null }).pipe(
      map((res) => {
        const raw = unwrapApiResponse(res);
        return raw.publicId ?? raw.PublicId ?? '';
      }),
    );
  }

  listMessages(conversationPublicId: string, pageNumber = 1, pageSize = 100): Observable<PagedResult<AiMessage>> {
    const params = new HttpParams()
      .set('PageNumber', String(pageNumber))
      .set('PageSize', String(pageSize));
    return this.http
      .get<ApiResponse<PagedResult<AiMessage>>>(`ai/conversations/${conversationPublicId}/messages`, { params })
      .pipe(map((res) => unwrapApiResponse(res)));
  }

  deleteConversation(conversationPublicId: string): Observable<void> {
    return this.http.delete<unknown>(`ai/conversations/${conversationPublicId}`).pipe(map(() => undefined));
  }
}
