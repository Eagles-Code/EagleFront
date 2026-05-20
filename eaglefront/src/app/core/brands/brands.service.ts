import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  BrandCreatePayload,
  BrandDetailDto,
  BrandListItemDto,
  BrandLookupItem,
  BrandUpdatePayload,
  BrandsListQuery,
  BrandsLookupQuery,
} from '../models/brand.model';
import {
  extractCreatedPublicId,
  normalizeBrandDetail,
  normalizeBrandLookupList,
  normalizePagedBrandResult,
} from './brand-dto-normalize';

function appendIfPresent(fd: FormData, key: string, value: string): void {
  fd.append(key, value);
}

function toBrandCreateFormData(p: BrandCreatePayload): FormData {
  const fd = new FormData();
  appendIfPresent(fd, 'NameAr', p.nameAr);
  appendIfPresent(fd, 'NameEn', p.nameEn);
  if (p.logoImage) {
    fd.append('LogoImage', p.logoImage, p.logoImage.name);
  }
  return fd;
}

function toBrandUpdateFormData(p: BrandUpdatePayload): FormData {
  const fd = new FormData();
  appendIfPresent(fd, 'Code', p.code);
  appendIfPresent(fd, 'NameAr', p.nameAr);
  appendIfPresent(fd, 'NameEn', p.nameEn);
  appendIfPresent(fd, 'IsActive', p.isActive ? 'true' : 'false');
  if (p.logoImage) {
    fd.append('LogoImage', p.logoImage, p.logoImage.name);
  }
  return fd;
}

function apiSucceeded(res: ApiResponse<unknown>): boolean {
  const r = res as ApiResponse<unknown> & { Succeeded?: boolean };
  return r.succeeded === true || r.Succeeded === true;
}

@Injectable({ providedIn: 'root' })
export class BrandsService {
  private readonly http = inject(HttpClient);

  /** `GET /api/brands` — requires `Catalog.Brand.View`. */
  listPaged(query: BrandsListQuery): Observable<PagedResult<BrandListItemDto>> {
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
    return this.http.get<ApiResponse<unknown>>('brands', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedBrandResult(raw)),
    );
  }

  /** `GET /api/brands/lookup` */
  lookup(query: BrandsLookupQuery = {}): Observable<BrandLookupItem[]> {
    let params = new HttpParams();
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>('brands/lookup', { params }).pipe(
      map((res) => normalizeBrandLookupList(extractApiList(res))),
    );
  }

  /** `GET /api/brands/{publicId}` */
  getByPublicId(publicId: string): Observable<BrandDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`brands/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeBrandDetail(raw)),
    );
  }

  /** `POST /api/brands` */
  create(body: BrandCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>('brands', toBrandCreateFormData(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing brand id in response', null, null);
        }
        return id;
      }),
    );
  }

  /** `PUT /api/brands/{publicId}` */
  update(publicId: string, body: BrandUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`brands/${encodeURIComponent(publicId)}`, toBrandUpdateFormData(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  /** `DELETE /api/brands/{publicId}` */
  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`brands/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (apiSucceeded(res)) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
