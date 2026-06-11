import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, switchMap, tap, throwError } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { normalizePagedNotificationResult, normalizeUserNotification } from './notification-dto-normalize';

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
  referenceEntityPublicId?: string | null;
  performedByUserId?: number | null;
  performedByUserName?: string | null;
  performedByUserNameAr?: string | null;
  performedByUserNameEn?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export type NotificationStatusFilter = 'All' | 'Read' | 'Unread';

export interface NotificationListQuery {
  pageNumber?: number;
  pageSize?: number;
  status?: NotificationStatusFilter;
  search?: string;
  sortBy?: 'createdAt' | 'status' | 'title';
  descending?: boolean;
  fromDate?: string;
  toDate?: string;
  unreadOnly?: boolean;
}

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  readonly unreadCount = signal(0);

  getTop(): Observable<UserNotificationDto[]> {
    return this.http.get<ApiResponse<unknown>>('notifications/top').pipe(
      map((res) => {
        const raw = unwrapApiResponse(res);
        return Array.isArray(raw) ? raw.map(normalizeUserNotification) : [];
      }),
    );
  }

  list(pageNumber = 1, pageSize = 20, unreadOnly?: boolean): Observable<PagedResult<UserNotificationDto>> {
    return this.listPaged({ pageNumber, pageSize, unreadOnly });
  }

  listPaged(query: NotificationListQuery = {}): Observable<PagedResult<UserNotificationDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber ?? 1))
      .set('PageSize', String(query.pageSize ?? 20));

    if (query.unreadOnly) {
      params = params.set('unreadOnly', 'true');
    }
    if (query.status && query.status !== 'All') {
      params = params.set('status', query.status);
    }
    if (query.search?.trim()) {
      params = params.set('Search', query.search.trim());
    }
    if (query.sortBy) {
      params = params.set('SortBy', query.sortBy);
    }
    if (query.descending !== undefined) {
      params = params.set('Descending', String(query.descending));
    }
    if (query.fromDate) {
      params = params.set('fromDate', query.fromDate);
    }
    if (query.toDate) {
      params = params.set('toDate', query.toDate);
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
    return this.http.put<unknown>(`notifications/${publicId}/read`, {}).pipe(
      map(() => undefined),
      tap(() => this.refreshUnreadCount().subscribe()),
    );
  }

  markUnread(publicId: string): Observable<void> {
    return this.http.put<unknown>(`notifications/${publicId}/unread`, {}).pipe(
      map(() => undefined),
      tap(() => this.refreshUnreadCount().subscribe()),
    );
  }

  markAllRead(): Observable<void> {
    return this.http.put<unknown>('notifications/read-all', {}).pipe(
      map(() => undefined),
      tap(() => this.refreshUnreadCount().subscribe()),
    );
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<unknown>(`notifications/${publicId}`).pipe(
      map(() => undefined),
      tap(() => this.refreshUnreadCount().subscribe()),
    );
  }

  deleteAll(): Observable<void> {
    return this.http.delete<unknown>('notifications/delete-all').pipe(
      map(() => undefined),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.deleteAllFallback();
        }
        return throwError(() => err);
      }),
      tap(() => this.refreshUnreadCount().subscribe()),
    );
  }

  /** Fallback when bulk endpoint is unavailable (older API build). */
  private deleteAllFallback(): Observable<void> {
    const deleteNextPage = (): Observable<void> =>
      this.listPaged({ pageNumber: 1, pageSize: 100 }).pipe(
        switchMap((pr) => {
          const items = pr.items ?? [];
          if (items.length === 0) {
            return of(undefined);
          }
          return forkJoin(
            items.map((n) =>
              this.http.delete<unknown>(`notifications/${n.publicId}`).pipe(map(() => undefined)),
            ),
          ).pipe(switchMap(() => deleteNextPage()));
        }),
      );

    return deleteNextPage();
  }
}
