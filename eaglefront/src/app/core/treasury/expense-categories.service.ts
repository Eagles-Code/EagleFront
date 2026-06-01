import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ExpenseCategoryCreatePayload,
  ExpenseCategoryDetailDto,
  ExpenseCategoryListItemDto,
  ExpenseCategoryUpdatePayload,
  ExpenseCategoriesListQuery,
} from '../models/expense-category.model';
import {
  extractCreatedExpenseCategoryPublicId,
  normalizeExpenseCategoryDetail,
  normalizePagedExpenseCategoryResult,
} from './expense-category-dto-normalize';

function toCreateBody(p: ExpenseCategoryCreatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
  };
  const accountId = p.defaultExpenseAccountPublicId?.trim();
  if (accountId) {
    body['DefaultExpenseAccountPublicId'] = accountId;
  }
  return body;
}

function toUpdateBody(p: ExpenseCategoryUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsActive: p.isActive,
  };
  const accountId = p.defaultExpenseAccountPublicId?.trim();
  if (accountId) {
    body['DefaultExpenseAccountPublicId'] = accountId;
  } else {
    body['DefaultExpenseAccountPublicId'] = null;
  }
  return body;
}

@Injectable({ providedIn: 'root' })
export class ExpenseCategoriesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/expense-categories';

  listPaged(query: ExpenseCategoriesListQuery): Observable<PagedResult<ExpenseCategoryListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedExpenseCategoryResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<ExpenseCategoryDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeExpenseCategoryDetail(raw)));
  }

  create(body: ExpenseCategoryCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedExpenseCategoryPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing expense category id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: ExpenseCategoryUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  delete(publicId: string): Observable<void> {
    return this.http.delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map((res) => {
        if (res.succeeded) {
          return;
        }
        throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
      }),
    );
  }
}
