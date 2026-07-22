import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ProjectCostCategoriesListQuery,
  ProjectCostCategoryCreatePayload,
  ProjectCostCategoryDetailDto,
  ProjectCostCategoryListItemDto,
  ProjectCostCategoryUpdatePayload,
} from '../models/project.model';
import {
  extractCreatedProjectPublicId,
  normalizePagedProjectCostCategoryResult,
  normalizeProjectCostCategoryDetail,
} from './project-dto-normalize';

@Injectable({ providedIn: 'root' })
export class ProjectCostCategoriesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'projects/cost-categories';

  listPaged(query: ProjectCostCategoriesListQuery): Observable<PagedResult<ProjectCostCategoryListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.isActive !== undefined && query.isActive !== null) {
      params = params.set('IsActive', String(query.isActive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedProjectCostCategoryResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<ProjectCostCategoryDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeProjectCostCategoryDetail(raw)));
  }

  create(body: ProjectCostCategoryCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(this.base, {
        NameAr: body.nameAr,
        NameEn: body.nameEn,
        SortOrder: body.sortOrder,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedProjectPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing cost category id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(publicId: string, body: ProjectCostCategoryUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, {
        PublicId: publicId,
        NameAr: body.nameAr,
        NameEn: body.nameEn,
        SortOrder: body.sortOrder,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  activate(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/activate`, {})
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  deactivate(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/deactivate`, {})
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }
}
