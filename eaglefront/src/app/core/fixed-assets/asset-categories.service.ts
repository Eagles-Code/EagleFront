import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  AssetCategoriesListQuery,
  AssetCategoryCreatePayload,
  AssetCategoryDetailDto,
  AssetCategoryListItemDto,
  AssetCategoryLookupDto,
  AssetCategoryUpdatePayload,
} from './asset-category.model';
import {
  extractCreatedPublicId,
  normalizeAssetCategoryDetail,
  normalizeAssetCategoryLookup,
  normalizePagedAssetCategoryItems,
} from './asset-categories-dto-normalize';

function toCategoryBody(p: AssetCategoryCreatePayload | AssetCategoryUpdatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    nameAr: p.nameAr,
    NameEn: p.nameEn,
    nameEn: p.nameEn,
    DepreciationMethod: p.depreciationMethod,
    depreciationMethod: p.depreciationMethod,
    DefaultUsefulLifeMonths: p.defaultUsefulLifeMonths,
    defaultUsefulLifeMonths: p.defaultUsefulLifeMonths,
    AssetAccountPublicId: p.assetAccountPublicId,
    assetAccountPublicId: p.assetAccountPublicId,
    AccumulatedDepreciationAccountPublicId: p.accumulatedDepreciationAccountPublicId,
    accumulatedDepreciationAccountPublicId: p.accumulatedDepreciationAccountPublicId,
    DepreciationExpenseAccountPublicId: p.depreciationExpenseAccountPublicId,
    depreciationExpenseAccountPublicId: p.depreciationExpenseAccountPublicId,
  };
}

@Injectable({ providedIn: 'root' })
export class AssetCategoriesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'fixed-assets/categories';

  listPaged(query: AssetCategoriesListQuery): Observable<PagedResult<AssetCategoryListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) params = params.set('Search', query.search.trim());
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedAssetCategoryItems(raw as { items?: unknown }) as PagedResult<AssetCategoryListItemDto>),
    );
  }

  lookup(includeInactive = false): Observable<AssetCategoryLookupDto[]> {
    const params = new HttpParams().set('IncludeInactive', String(includeInactive));
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeAssetCategoryLookup(row))),
    );
  }

  getByPublicId(publicId: string): Observable<AssetCategoryDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeAssetCategoryDetail(raw)),
    );
  }

  create(body: AssetCategoryCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCategoryBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) throw new ApiBusinessError('Missing asset category id in response', null, null);
        return id;
      }),
    );
  }

  update(publicId: string, body: AssetCategoryUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toCategoryBody(body))
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  private assertSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) return;
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
