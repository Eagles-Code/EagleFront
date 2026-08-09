import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import { appendSummaryParams } from '../ui/management-summary.util';
import type { RoleSummary } from '../models/identity.model';
import type {
  PermissionLookupItemDto,
  ReplaceRolePermissionsPayload,
  RoleCreatePayload,
  RoleDetailDto,
  RoleListItemDto,
  RoleUpdatePayload,
  RolesListQuery,
  RolesPagedResult,
  RolesSummaryDto,
  RolesSummaryQuery,
} from '../models/roles.model';
import { environment } from '../../../environments/environment';

/**
 * Roles API — `GET/POST/PUT/DELETE /api/roles` (docs/01 Auth-Identity).
 * `list()` remains compatible with user role pickers (maps paged `roles` → `RoleSummary[]`).
 */
@Injectable({ providedIn: 'root' })
export class RolesService {
  private readonly http = inject(HttpClient);

  /** Assignable roles for user forms — first page, large size. */
  list(): Observable<RoleSummary[]> {
    return this.listPaged({ pageNumber: 1, pageSize: 500, includeInactive: false }).pipe(
      map((pr) =>
        pr.items.map((r) => ({
          rolePublicId: r.publicId,
          code: r.code,
          nameAr: r.nameAr,
          nameEn: r.nameEn,
        })),
      ),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.listLegacyIdentityRoles();
        }
        return throwError(() => err);
      }),
    );
  }

  /** `GET roles` — requires `Core.Role.View`. */
  listPaged(query: RolesListQuery): Observable<RolesPagedResult> {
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
    return this.http
      .get<ApiResponse<RolesPagedResult>>('roles', { params })
      .pipe(map(unwrapApiResponse));
  }

  /** `GET roles/summary` — requires `Core.Role.View`. */
  getSummary(query?: RolesSummaryQuery): Observable<RolesSummaryDto> {
    let params = new HttpParams();
    if (query) {
      params = appendSummaryParams(params, {
        IncludeInactive: query.includeInactive,
      });
    }
    return this.http.get<ApiResponse<RolesSummaryDto>>('roles/summary', { params }).pipe(map(unwrapApiResponse));
  }

  /** `GET roles/{publicId}` — requires `Core.Role.View`. */
  getByPublicId(publicId: string): Observable<RoleDetailDto> {
    return this.http
      .get<ApiResponse<RoleDetailDto>>(`roles/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => normalizeRoleDetail(unwrapApiResponse(res))));
  }

  /** `POST roles` — requires `Core.Role.Create`. Returns new role public id. */
  createRole(body: RoleCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>('roles', body).pipe(
      map((res) => {
        const data = unwrapApiResponse(res) as unknown;
        if (typeof data === 'string') {
          return data;
        }
        if (data && typeof data === 'object' && 'publicId' in data) {
          return String((data as RoleListItemDto).publicId);
        }
        throw new ApiBusinessError('Unexpected create role response', null, null);
      }),
    );
  }

  /** `PUT roles/{publicId}` — requires `Core.Role.Edit`. */
  updateRole(publicId: string, body: RoleUpdatePayload): Observable<RoleDetailDto> {
    return this.http
      .put<ApiResponse<RoleDetailDto>>(`roles/${encodeURIComponent(publicId)}`, body)
      .pipe(map(unwrapApiResponse));
  }

  /** `DELETE roles/{publicId}` — requires `Core.Role.Delete`. */
  deleteRole(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`roles/${encodeURIComponent(publicId)}`).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }

  /** `GET roles/permissions/lookup` — requires `Core.Role.View`. */
  getPermissionsLookup(): Observable<PermissionLookupItemDto[]> {
    return this.http
      .get<ApiResponse<unknown>>('roles/permissions/lookup')
      .pipe(map((res) => extractApiList<PermissionLookupItemDto>(res)));
  }

  /** `PUT roles/{publicId}/permissions` — requires `Core.Role.Edit`. */
  replaceRolePermissions(publicId: string, body: ReplaceRolePermissionsPayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`roles/${encodeURIComponent(publicId)}/permissions`, body)
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  private listLegacyIdentityRoles(): Observable<RoleSummary[]> {
    const primary = environment.apiPaths.rolesList;
    const alternate = primary === 'identity/roles' ? 'roles' : 'identity/roles';
    return this.fetchLegacyList(primary).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404 && alternate !== primary) {
          return this.fetchLegacyList(alternate);
        }
        return throwError(() => err);
      }),
    );
  }

  private fetchLegacyList(path: string): Observable<RoleSummary[]> {
    return this.http.get<ApiResponse<unknown>>(path).pipe(
      map((res) =>
        extractApiList<Record<string, unknown>>(res).map((raw) => {
          const rolePublicId = String(raw['rolePublicId'] ?? raw['publicId'] ?? '');
          return {
            rolePublicId,
            code: String(raw['code'] ?? ''),
            nameAr: String(raw['nameAr'] ?? ''),
            nameEn: String(raw['nameEn'] ?? ''),
          } satisfies RoleSummary;
        }),
      ),
    );
  }
}

/** Maps API `publicId` on permission rows to `permissionPublicId` expected by the UI. */
function normalizeRoleDetail(role: RoleDetailDto): RoleDetailDto {
  return {
    ...role,
    permissions: (role.permissions ?? []).map((p) => {
      const raw = p as RoleDetailDto['permissions'][number] & { publicId?: string; PublicId?: string };
      const permissionPublicId =
        raw.permissionPublicId?.trim() ||
        raw.publicId?.trim() ||
        raw.PublicId?.trim() ||
        '';
      return { ...p, permissionPublicId };
    }),
  };
}
