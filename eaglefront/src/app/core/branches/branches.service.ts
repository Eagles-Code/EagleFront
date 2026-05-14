import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  BranchCreatePayload,
  BranchDetailDto,
  BranchUpdatePayload,
  BranchesListQuery,
  BranchListItemDto,
} from '../models/branch.model';
import {
  extractCreatedPublicId,
  normalizeBranchDetail,
  normalizePagedBranchItems,
} from './branch-dto-normalize';

/** Eagle APIs often expect PascalCase JSON on commands (see docs/02-CORE-SETUP). */
function toBranchCreateBody(p: BranchCreatePayload): Record<string, unknown> {
  const o: Record<string, unknown> = {
    OrganizationPublicId: p.organizationPublicId,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsMain: p.isMain ?? false,
  };
  if (p.countryPublicId != null && String(p.countryPublicId).trim() !== '') {
    o['CountryPublicId'] = String(p.countryPublicId).trim();
  }
  return o;
}

function toBranchUpdateBody(p: BranchUpdatePayload): Record<string, unknown> {
  const o: Record<string, unknown> = {
    Code: p.code.trim(),
    OrganizationPublicId: p.organizationPublicId,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsMain: p.isMain ?? false,
    IsActive: p.isActive,
  };
  if (p.countryPublicId != null && String(p.countryPublicId).trim() !== '') {
    o['CountryPublicId'] = String(p.countryPublicId).trim();
  }
  return o;
}

@Injectable({ providedIn: 'root' })
export class BranchesService {
  private readonly http = inject(HttpClient);

  /** `GET /api/branches` — requires `Core.Branch.View`. */
  listPaged(query: BranchesListQuery): Observable<PagedResult<BranchListItemDto>> {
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
    const oid = query.organizationPublicId?.trim();
    if (oid) {
      params = params.set('OrganizationPublicId', oid);
    }
    return this.getPaged('branches', params).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.getPaged('core/branches', params);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `GET /api/branches/{publicId}` — requires `Core.Branch.View`. */
  getByPublicId(publicId: string): Observable<BranchDetailDto> {
    const path = `branches/${encodeURIComponent(publicId)}`;
    const alt = `core/branches/${encodeURIComponent(publicId)}`;
    return this.http.get<ApiResponse<unknown>>(path).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeBranchDetail(raw)),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http.get<ApiResponse<unknown>>(alt).pipe(
            map(unwrapApiResponse),
            map((raw) => normalizeBranchDetail(raw)),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  /** `POST /api/branches` — returns new branch public id (docs: Result&lt;Guid&gt;). */
  create(body: BranchCreatePayload): Observable<string> {
    return this.postCreate('branches', body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.postCreate('core/branches', body);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `PUT /api/branches/{publicId}` */
  update(publicId: string, body: BranchUpdatePayload): Observable<void> {
    return this.putVoid(`branches/${encodeURIComponent(publicId)}`, body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.putVoid(`core/branches/${encodeURIComponent(publicId)}`, body);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `DELETE /api/branches/{publicId}` */
  delete(publicId: string): Observable<void> {
    return this.deleteVoid(`branches/${encodeURIComponent(publicId)}`).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.deleteVoid(`core/branches/${encodeURIComponent(publicId)}`);
        }
        return throwError(() => err);
      }),
    );
  }

  private getPaged(
    path: string,
    params: HttpParams,
  ): Observable<PagedResult<BranchListItemDto>> {
    return this.http.get<ApiResponse<PagedResult<unknown>>>(path, { params }).pipe(
      map(unwrapApiResponse),
      map((pr) => normalizePagedBranchItems(pr) as PagedResult<BranchListItemDto>),
    );
  }

  private postCreate(path: string, body: BranchCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(path, toBranchCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing branch id in response', null, null);
        }
        return id;
      }),
    );
  }

  private putVoid(path: string, body: BranchUpdatePayload): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(path, toBranchUpdateBody(body)).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }

  private deleteVoid(path: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(path).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }
}
