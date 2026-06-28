import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  CategoriesListQuery,
  CategoriesLookupQuery,
  CategoriesTreeQuery,
  CategoryCreatePayload,
  CategoryDetailDto,
  CategoryListItemDto,
  CategoryLookupItem,
  CategoryTreeNodeDto,
  CategoryUpdatePayload,
} from '../models/category.model';
import {
  extractCreatedPublicId,
  normalizeCategoryDetail,
  normalizeCategoryLookupList,
  normalizeCategoryTree,
  normalizePagedCategoryResult,
} from './category-dto-normalize';

function appendIfPresent(fd: FormData, key: string, value: string | number | boolean | null | undefined): void {
  if (value === null || value === undefined || value === '') {
    return;
  }
  fd.append(key, String(value));
}

function toCategoryCreateFormData(p: CategoryCreatePayload): FormData {
  const fd = new FormData();
  appendIfPresent(fd, 'ParentCategoryPublicId', p.parentCategoryPublicId);
  appendIfPresent(fd, 'NameAr', p.nameAr);
  appendIfPresent(fd, 'NameEn', p.nameEn);
  appendIfPresent(fd, 'DisplayOrder', p.displayOrder);
  if (p.logoImage) {
    fd.append('LogoImage', p.logoImage, p.logoImage.name);
  }
  return fd;
}

function toCategoryUpdateFormData(p: CategoryUpdatePayload): FormData {
  const fd = toCategoryCreateFormData(p);
  appendIfPresent(fd, 'Code', p.code);
  appendIfPresent(fd, 'IsActive', p.isActive ? 'true' : 'false');
  return fd;
}

function apiSucceeded(res: ApiResponse<unknown>): boolean {
  const r = res as ApiResponse<unknown> & { Succeeded?: boolean };
  return r.succeeded === true || r.Succeeded === true;
}

@Injectable({ providedIn: 'root' })
export class CategoriesService {
  private readonly http = inject(HttpClient);

  /** `GET /api/categories` — requires `Catalog.Category.View`. */
  listPaged(query: CategoriesListQuery): Observable<PagedResult<CategoryListItemDto>> {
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
    if (query.parentCategoryPublicId?.trim()) {
      params = params.set('ParentCategoryPublicId', query.parentCategoryPublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>('categories', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedCategoryResult(raw)),
    );
  }

  /** `GET /api/categories/tree` */
  tree(query: CategoriesTreeQuery = {}): Observable<CategoryTreeNodeDto[]> {
    let params = new HttpParams();
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>('categories/tree', { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeCategoryTree(raw)),
    );
  }

  /** `GET /api/categories/lookup` */
  lookup(query: CategoriesLookupQuery = {}): Observable<CategoryLookupItem[]> {
    let params = new HttpParams();
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    if (query.parentCategoryPublicId?.trim()) {
      params = params.set('ParentCategoryPublicId', query.parentCategoryPublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>('categories/lookup', { params }).pipe(
      map((res) => normalizeCategoryLookupList(extractApiList(res))),
    );
  }

  /** `GET /api/categories/{publicId}` */
  getByPublicId(publicId: string): Observable<CategoryDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`categories/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeCategoryDetail(raw)),
    );
  }

  /** `POST /api/categories` */
  create(body: CategoryCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>('categories', toCategoryCreateFormData(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing category id in response', null, null);
        }
        return id;
      }),
    );
  }

  /** `PUT /api/categories/{publicId}` */
  update(publicId: string, body: CategoryUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`categories/${encodeURIComponent(publicId)}`, toCategoryUpdateFormData(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  /** `DELETE /api/categories/{publicId}` */
  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`categories/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (apiSucceeded(res)) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
