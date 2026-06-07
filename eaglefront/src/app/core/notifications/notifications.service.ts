import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { normalizePagedNotificationResult } from './notification-dto-normalize';

export interface UserNotificationDto {
  publicId: string;
  type: number;
  priority: number;
  titleAr: string;
  titleEn: string;
  messageAr?: string | null;
  messageEn?: string | null;
  referenceEntityType?: number | null;
  referenceEntityId?: number | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  readonly unreadCount = signal(0);

  list(pageNumber = 1, pageSize = 20, unreadOnly?: boolean): Observable<PagedResult<UserNotificationDto>> {
    let params = new HttpParams().set('PageNumber', String(pageNumber)).set('PageSize', String(pageSize));
    if (unreadOnly) {
      params = params.set('unreadOnly', 'true');
    }
    return this.http.get<ApiResponse<unknown>>('notifications', { params }).pipe(
      map((res) => normalizePagedNotificationResult(unwrapApiResponse(res))),
    );
  }

  refreshUnreadCount(): Observable<number> {
    return this.http.get<ApiResponse<number>>('notifications/unread-count').pipe(
      map((res) => unwrapApiResponse(res) ?? 0),
      tap((n) => this.unreadCount.set(n)),
      catchError(() => {
        this.unreadCount.set(0);
        return of(0);
      }),
    );
  }

  markRead(publicId: string): Observable<void> {
    return this.http.patch<unknown>(`notifications/${publicId}/read`, {}).pipe(map(() => undefined));
  }
}
