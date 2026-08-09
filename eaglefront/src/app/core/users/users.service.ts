import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import type { Observable } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import { ApiBusinessError } from '../errors/api-business.error';
import type {
  UserCreatePayload,
  UserListItemDto,
  UserUpdatePayload,
  UsersListQuery,
  UsersSummaryDto,
  UsersSummaryQuery,
} from '../models/users.model';
import { normalizePagedUserListResult, normalizeUserListItem } from './users-dto-normalize';

function toCreateBody(p: UserCreatePayload): Record<string, unknown> {
  const o: Record<string, unknown> = {
    UserName: p.userName.trim(),
    Password: p.password,
    Email: p.email.trim(),
    Phone: p.phone.trim(),
    FullNameAr: p.fullNameAr.trim(),
    FullNameEn: p.fullNameEn.trim(),
    IsActive: p.isActive ?? true,
  };
  if (p.rolePublicIds?.length) {
    o['RolePublicIds'] = [...p.rolePublicIds];
  }
  return o;
}

function toUserUpdateBody(p: UserUpdatePayload): Record<string, unknown> {
  const o: Record<string, unknown> = {
    UserName: p.userName.trim(),
    FullNameAr: p.fullNameAr?.trim() ?? null,
    FullNameEn: p.fullNameEn?.trim() ?? null,
    Email: p.email?.trim() ?? null,
    Phone: p.phone?.trim() ?? null,
    IsLocked: p.isLocked ?? false,
    IsActive: p.isActive ?? true,
  };
  const pwd = p.newPassword?.trim();
  if (pwd) {
    o['NewPassword'] = pwd;
  }
  if (p.preferredLanguageId != null) {
    o['PreferredLanguageId'] = p.preferredLanguageId;
  }
  return o;
}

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
  getSummary(query?: UsersSummaryQuery): Observable<UsersSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        Status: query.status?.trim(),
      });
    }
    return this.http
      .get<ApiResponse<UsersSummaryDto>>('users/summary', { params })
      .pipe(map(unwrapApiResponse));
  }

  /** `GET /api/users/{publicId}` — detail for view/edit. */
  getByPublicId(publicId: string): Observable<UserListItemDto> {
    return this.http
      .get<ApiResponse<UserListItemDto>>(`users/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeUserListItem(raw)));
  }

  /** `POST /api/users` — create user; requires `Core.User.Create`. */
  createUser(body: UserCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>('users', toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        if (typeof raw === 'string') {
          return raw;
        }
        if (raw && typeof raw === 'object' && 'publicId' in raw) {
          return String((raw as UserListItemDto).publicId);
        }
        throw new ApiBusinessError('Unexpected create user response', null, null);
      }),
    );
  }

  /** `PUT /api/users/{publicId}` — update profile; requires `Core.User.Edit`. */
  updateUser(publicId: string, body: UserUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`users/${encodeURIComponent(publicId)}`, toUserUpdateBody(body))
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  /** `PUT /api/users/{publicId}/roles` — requires `Core.User.Edit`. */
  assignUserRoles(publicId: string, rolePublicIds: readonly string[]): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`users/${encodeURIComponent(publicId)}/roles`, {
        RolePublicIds: rolePublicIds,
      })
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  /** `PUT /api/users/{publicId}/branch-access` — requires `Core.PartnerAccess.Edit`. */
  setUserBranchAccess(publicId: string, branchPublicIds: readonly string[]): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`users/${encodeURIComponent(publicId)}/branch-access`, {
        Items: branchPublicIds.map((branchPublicId) => ({
          BranchPublicId: branchPublicId,
          CanManage: false,
        })),
      })
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  /** `POST /api/users/{publicId}/deactivate` — requires `Core.User.Edit`. */
  deactivateUser(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`users/${encodeURIComponent(publicId)}/deactivate`, {})
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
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
