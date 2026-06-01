import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  PriceListCreatePayload,
  PriceListDetailDto,
  PriceListListItemDto,
  PriceListLookupItem,
  PriceListUpdatePayload,
  PriceListsListQuery,
  PriceListsLookupQuery,
} from '../models/price-list.model';
import {
  extractCreatedPublicId,
  normalizePagedPriceListResult,
  normalizePriceListDetail,
  normalizePriceListLookupList,
} from './price-list-dto-normalize';

function toPriceListCreateBody(p: PriceListCreatePayload): Record<string, unknown> {
  const o: Record<string, unknown> = {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    PriceType: p.priceType,
    IsDefault: p.isDefault,
  };
  if (p.branchPublicId?.trim()) {
    o['BranchPublicId'] = p.branchPublicId.trim();
  }
  if (p.startDate?.trim()) {
    o['StartDate'] = p.startDate.trim();
  }
  if (p.endDate?.trim()) {
    o['EndDate'] = p.endDate.trim();
  }
  return o;
}

function toPriceListUpdateBody(p: PriceListUpdatePayload): Record<string, unknown> {
  return {
    ...toPriceListCreateBody(p),
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class PriceListsService {
  private readonly http = inject(HttpClient);

  /** `GET /api/price-lists` — requires `Catalog.PriceList.View`. */
  listPaged(query: PriceListsListQuery): Observable<PagedResult<PriceListListItemDto>> {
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
    if (query.priceType !== undefined && query.priceType !== null) {
      params = params.set('PriceType', String(query.priceType));
    }
    const bid = query.branchPublicId?.trim();
    if (bid) {
      params = params.set('BranchPublicId', bid);
    }
    return this.http.get<ApiResponse<unknown>>('price-lists', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedPriceListResult(raw)),
    );
  }

  /** `GET /api/price-lists/lookup` */
  lookup(query: PriceListsLookupQuery = {}): Observable<PriceListLookupItem[]> {
    let params = new HttpParams();
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>('price-lists/lookup', { params }).pipe(
      map((res) => normalizePriceListLookupList(extractApiList(res))),
    );
  }

  /** `GET /api/price-lists/{publicId}` */
  getByPublicId(publicId: string): Observable<PriceListDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`price-lists/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePriceListDetail(raw)),
    );
  }

  /** `POST /api/price-lists` */
  create(body: PriceListCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>('price-lists', toPriceListCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing price list id in response', null, null);
        }
        return id;
      }),
    );
  }

  /** `PUT /api/price-lists/{publicId}` */
  update(publicId: string, body: PriceListUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`price-lists/${encodeURIComponent(publicId)}`, toPriceListUpdateBody(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  /** `DELETE /api/price-lists/{publicId}` */
  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`price-lists/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
