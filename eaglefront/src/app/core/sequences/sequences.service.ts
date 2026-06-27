import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import {
  SequenceResetPolicy,
  SEQUENCE_RESET_POLICY_API_NAME,
  type SequenceDetailDto,
  type SequenceEntityLookupItem,
  type SequenceListItemDto,
  type SequenceLookupItem,
  type SequenceResetPolicyValue,
  type SequenceCreatePayload,
  type SequenceUpdatePayload,
  type SequencesListQuery,
  type SequencesLookupQuery,
} from '../models/sequence.model';
import {
  extractCreatedPublicId,
  normalizePagedSequenceResult,
  normalizeSequenceDetail,
  normalizeSequenceEntityList,
  normalizeSequenceLookupList,
} from './sequence-dto-normalize';

function toSequenceCreateBody(p: SequenceCreatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    Code: p.code.trim(),
    NameAr: p.nameAr.trim(),
    NameEn: p.nameEn.trim(),
    EntityName: p.entityName.trim(),
    CurrentValue: p.currentValue,
    IncrementBy: p.incrementBy,
    PaddingLength: p.paddingLength,
    ResetPolicy: SEQUENCE_RESET_POLICY_API_NAME[p.resetPolicy] ?? 'None',
  };
  if (p.branchPublicId?.trim()) {
    body['BranchPublicId'] = p.branchPublicId.trim();
  }
  if (p.year !== undefined && p.year !== null) {
    body['Year'] = p.year;
  }
  if (p.month !== undefined && p.month !== null) {
    body['Month'] = p.month;
  }
  return body;
}

function toSequenceUpdateBody(p: SequenceUpdatePayload): Record<string, unknown> {
  return {
    ...toSequenceCreateBody(p),
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class SequencesService {
  private readonly http = inject(HttpClient);

  /** `GET /api/sequences` — requires `Core.Sequence.View`. */
  listPaged(query: SequencesListQuery): Observable<PagedResult<SequenceListItemDto>> {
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
    return this.getPaged('sequences', params).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.getPaged('core/sequences', params);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `GET /api/sequences/lookup` */
  lookup(query: SequencesLookupQuery = {}): Observable<SequenceLookupItem[]> {
    let params = new HttpParams();
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.fetchLookup('sequences/lookup', params).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.fetchLookup('core/sequences/lookup', params);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `GET /api/sequences/entities` */
  getEntities(): Observable<SequenceEntityLookupItem[]> {
    return this.http.get<ApiResponse<unknown>>('sequences/entities').pipe(
      map((res) => normalizeSequenceEntityList(extractApiList(res))),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http
            .get<ApiResponse<unknown>>('core/sequences/entities')
            .pipe(map((res) => normalizeSequenceEntityList(extractApiList(res))));
        }
        return throwError(() => err);
      }),
    );
  }

  /** `GET /api/sequences/{publicId}` */
  getByPublicId(publicId: string): Observable<SequenceDetailDto> {
    const path = `sequences/${encodeURIComponent(publicId)}`;
    const alt = `core/sequences/${encodeURIComponent(publicId)}`;
    return this.http.get<ApiResponse<unknown>>(path).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeSequenceDetail(raw)),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http.get<ApiResponse<unknown>>(alt).pipe(
            map(unwrapApiResponse),
            map((raw) => normalizeSequenceDetail(raw)),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  /** `POST /api/sequences` */
  create(body: SequenceCreatePayload): Observable<string> {
    return this.postCreate('sequences', body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.postCreate('core/sequences', body);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `PUT /api/sequences/{publicId}` */
  update(publicId: string, body: SequenceUpdatePayload): Observable<void> {
    return this.putVoid(`sequences/${encodeURIComponent(publicId)}`, body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.putVoid(`core/sequences/${encodeURIComponent(publicId)}`, body);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `DELETE /api/sequences/{publicId}` — soft-deactivates on server. */
  deactivate(publicId: string): Observable<void> {
    return this.deleteVoid(`sequences/${encodeURIComponent(publicId)}`).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.deleteVoid(`core/sequences/${encodeURIComponent(publicId)}`);
        }
        return throwError(() => err);
      }),
    );
  }

  private getPaged(path: string, params: HttpParams): Observable<PagedResult<SequenceListItemDto>> {
    return this.http.get<ApiResponse<unknown>>(path, { params }).pipe(
      map(unwrapApiResponse),
      map((pr) => normalizePagedSequenceResult(pr)),
    );
  }

  private fetchLookup(path: string, params: HttpParams): Observable<SequenceLookupItem[]> {
    return this.http.get<ApiResponse<unknown>>(path, { params }).pipe(
      map((res) => normalizeSequenceLookupList(extractApiList(res))),
    );
  }

  private postCreate(path: string, body: SequenceCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(path, toSequenceCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing sequence id in response', null, null);
        }
        return id;
      }),
    );
  }

  private putVoid(path: string, body: SequenceUpdatePayload): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(path, toSequenceUpdateBody(body)).pipe(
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
