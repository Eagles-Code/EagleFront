import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { ApiBusinessError } from '../errors/api-business.error';
import type {
  UserCreatePayload,
  UserListItemDto,
  UserUpdatePayload,
  UsersListQuery,
  UsersSummaryDto,
} from '../models/users.model';
import { normalizePagedUserListResult, normalizeUserListItem } from './users-dto-normalize';

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);

  /** `GET /api/users` — requires `Core.User.View`. */
  listPaged(query: UsersListQuery): Observable<PagedResult<UserListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.sortBy?.trim()) {
      params = params.set('SortBy', query.sortBy.trim());
    }
    if (query.descending !== undefined && query.descending !== null) {
      params = params.set('Descending', String(query.descending));
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    const st = query.status?.trim();
    if (st) {
      params = params.set('Status', st);
    }
    const rid = query.rolePublicId?.trim();
    if (rid) {
      params = params.set('RolePublicId', rid);
    }
    return this.http
      .get<ApiResponse<PagedResult<UserListItemDto>>>('users', { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizePagedUserListResult(raw)),
      );
  }

  /** `GET /api/users/summary` — requires `Core.User.View`. */
  getSummary(): Observable<UsersSummaryDto> {
    return this.http
      .get<ApiResponse<UsersSummaryDto>>('users/summary')
      .pipe(map(unwrapApiResponse));
  }

  /** `GET /api/users/{publicId}` — detail for view/edit. */
  getByPublicId(publicId: string): Observable<UserListItemDto> {
    return this.http
      .get<ApiResponse<UserListItemDto>>(`users/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeUserListItem(raw)));
  }

  /** `POST /api/users` — create user; requires elevated permission (often Core.User.Edit). */
  createUser(body: UserCreatePayload): Observable<UserListItemDto> {
    return this.http.post<ApiResponse<UserListItemDto>>('users', body).pipe(map(unwrapApiResponse));
  }

  /** `PATCH /api/users/{publicId}` — update profile fields or `isActive`. */
  updateUser(publicId: string, body: UserUpdatePayload): Observable<UserListItemDto> {
    return this.http
      .patch<ApiResponse<UserListItemDto>>(`users/${encodeURIComponent(publicId)}`, body)
      .pipe(map(unwrapApiResponse));
  }

  /** `DELETE /api/users/{publicId}` — remove user; success may return no payload body. */
  deleteUser(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`users/${encodeURIComponent(publicId)}`).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }
}
