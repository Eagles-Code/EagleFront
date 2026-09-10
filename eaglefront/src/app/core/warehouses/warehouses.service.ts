import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { extractApiList } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  WarehouseCreatePayload,
  WarehouseCreateResult,
  WarehouseDetailDto,
  WarehouseLinkAllProductsResult,
  WarehouseLookupItem,
  WarehouseListItemDto,
  WarehouseUpdatePayload,
  WarehousesListQuery,
  WarehousesLookupQuery,
} from '../models/warehouse.model';
import {
  normalizePagedWarehouseResult,
  normalizeWarehouseCreateResult,
  normalizeWarehouseDetail,
  normalizeWarehouseLinkAllProductsResult,
  normalizeWarehouseLookupList,
  lookupItemToListItem,
} from './warehouse-dto-normalize';

function toWarehouseCreateBody(p: WarehouseCreatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    BranchPublicId: p.branchPublicId,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsDefault: p.isDefault ?? false,
    CostingMethod: p.costingMethod ?? 1,
    UsageType: p.usageType ?? 1,
  };
  if (p.linkAllProducts) {
    body['LinkAllProducts'] = true;
  }
  return body;
}

function toWarehouseUpdateBody(p: WarehouseUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    Code: p.code.trim(),
    BranchPublicId: p.branchPublicId,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsDefault: p.isDefault,
    CostingMethod: p.costingMethod,
    IsActive: p.isActive,
  };
  if (p.usageType !== undefined) {
    body['UsageType'] = p.usageType;
  }
  return body;
}

@Injectable({ providedIn: 'root' })
export class WarehousesService {
  private readonly http = inject(HttpClient);

  /** `GET /api/warehouses` — requires `Core.Warehouse.View`. */
  listPaged(query: WarehousesListQuery): Observable<PagedResult<WarehouseListItemDto>> {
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
    return this.getPaged('warehouses', params).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.getPaged('core/warehouses', params);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `GET /api/warehouses/lookup` */
  lookup(query: WarehousesLookupQuery = {}): Observable<WarehouseLookupItem[]> {
    let params = new HttpParams();
    const branch = query.branchPublicId?.trim();
    if (branch) {
      params = params.set('branchPublicId', branch);
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('includeInactive', String(query.includeInactive));
    }
    if (query.usageType !== undefined && query.usageType !== null) {
      params = params.set('usageType', String(query.usageType));
    }
    if (query.excludeFromCount) {
      params = params.set('excludeFromCount', 'true');
    }
    return this.fetchLookup('warehouses/lookup', params).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.fetchLookup('core/warehouses/lookup', params);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `GET /api/warehouses/{publicId}` */
  getByPublicId(publicId: string): Observable<WarehouseDetailDto> {
    const path = `warehouses/${encodeURIComponent(publicId)}`;
    const alt = `core/warehouses/${encodeURIComponent(publicId)}`;
    return this.http.get<ApiResponse<unknown>>(path).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeWarehouseDetail(raw)),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http.get<ApiResponse<unknown>>(alt).pipe(
            map(unwrapApiResponse),
            map((raw) => normalizeWarehouseDetail(raw)),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  /** `POST /api/warehouses` */
  create(body: WarehouseCreatePayload): Observable<WarehouseCreateResult> {
    return this.postCreate('warehouses', body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.postCreate('core/warehouses', body);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `PUT /api/warehouses/{publicId}` */
  update(publicId: string, body: WarehouseUpdatePayload): Observable<void> {
    return this.putVoid(`warehouses/${encodeURIComponent(publicId)}`, body).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.putVoid(`core/warehouses/${encodeURIComponent(publicId)}`, body);
        }
        return throwError(() => err);
      }),
    );
  }

  /** `POST /api/warehouses/{publicId}/products/link-all` */
  linkAllProducts(publicId: string): Observable<WarehouseLinkAllProductsResult> {
    const path = `warehouses/${encodeURIComponent(publicId)}/products/link-all`;
    const alt = `core/warehouses/${encodeURIComponent(publicId)}/products/link-all`;
    return this.http.post<ApiResponse<unknown>>(path, {}).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeWarehouseLinkAllProductsResult(raw)),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.http.post<ApiResponse<unknown>>(alt, {}).pipe(
            map(unwrapApiResponse),
            map((raw) => normalizeWarehouseLinkAllProductsResult(raw)),
          );
        }
        return throwError(() => err);
      }),
    );
  }

  /** `DELETE /api/warehouses/{publicId}` */
  delete(publicId: string): Observable<void> {
    return this.deleteVoid(`warehouses/${encodeURIComponent(publicId)}`).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return this.deleteVoid(`core/warehouses/${encodeURIComponent(publicId)}`);
        }
        return throwError(() => err);
      }),
    );
  }

  private getPaged(
    path: string,
    params: HttpParams,
  ): Observable<PagedResult<WarehouseListItemDto>> {
    return this.http.get<ApiResponse<unknown>>(path, { params }).pipe(
      map(unwrapApiResponse),
      map((pr) => normalizePagedWarehouseResult(pr)),
    );
  }

  private fetchLookup(path: string, params: HttpParams): Observable<WarehouseLookupItem[]> {
    return this.http.get<ApiResponse<unknown>>(path, { params }).pipe(
      map((res) => normalizeWarehouseLookupList(extractApiList(res))),
    );
  }

  /** Branch-filtered list via lookup endpoint (when list API has no branch filter). */
  listByBranchLookup(query: WarehousesLookupQuery): Observable<WarehouseListItemDto[]> {
    return this.lookup(query).pipe(map((items) => items.map((row) => lookupItemToListItem(row))));
  }

  private postCreate(path: string, body: WarehouseCreatePayload): Observable<WarehouseCreateResult> {
    return this.http.post<ApiResponse<unknown>>(path, toWarehouseCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const result = normalizeWarehouseCreateResult(raw);
        if (!result.publicId) {
          throw new ApiBusinessError('Missing warehouse id in response', null, null);
        }
        return result;
      }),
    );
  }

  private putVoid(path: string, body: WarehouseUpdatePayload): Observable<void> {
    return this.http.put<ApiResponse<unknown>>(path, toWarehouseUpdateBody(body)).pipe(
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
