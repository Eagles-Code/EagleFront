import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  PartnerPriceListCreatePayload,
  PartnerPriceListDetailDto,
  PartnerPriceListUpdatePayload,
  PartnerSubResourceListQuery,
} from '../models/partner.model';
import {
  extractCreatedPublicId,
  normalizePartnerPriceList,
  normalizePartnerPriceListList,
} from './partner-dto-normalize';

function apiSucceeded(res: ApiResponse<unknown>): boolean {
  const r = res as ApiResponse<unknown> & { Succeeded?: boolean };
  return r.succeeded === true || r.Succeeded === true;
}

function listParams(query: PartnerSubResourceListQuery = {}): HttpParams {
  return new HttpParams()
    .set('PageNumber', String(query.pageNumber ?? 1))
    .set('PageSize', String(query.pageSize ?? 100));
}

@Injectable({ providedIn: 'root' })
export class PartnerPriceListsService {
  private readonly http = inject(HttpClient);

  private path(partnerPublicId: string): string {
    return `partners/${encodeURIComponent(partnerPublicId)}/price-lists`;
  }

  list(partnerPublicId: string, query: PartnerSubResourceListQuery = {}): Observable<PartnerPriceListDetailDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(this.path(partnerPublicId), { params: listParams(query) })
      .pipe(map((res) => normalizePartnerPriceListList(extractApiList(res))));
  }

  get(partnerPublicId: string, assignmentPublicId: string): Observable<PartnerPriceListDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.path(partnerPublicId)}/${encodeURIComponent(assignmentPublicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePartnerPriceList(raw)));
  }

  create(partnerPublicId: string, body: PartnerPriceListCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(this.path(partnerPublicId), {
        PriceListPublicId: body.priceListPublicId,
        StartDate: body.startDate ?? null,
        EndDate: body.endDate ?? null,
        IsActive: body.isActive ?? true,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing price list assignment id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(
    partnerPublicId: string,
    assignmentPublicId: string,
    body: PartnerPriceListUpdatePayload,
  ): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.path(partnerPublicId)}/${encodeURIComponent(assignmentPublicId)}`, {
        PriceListPublicId: body.priceListPublicId,
        StartDate: body.startDate ?? null,
        EndDate: body.endDate ?? null,
        IsActive: body.isActive,
      })
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  delete(partnerPublicId: string, assignmentPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.path(partnerPublicId)}/${encodeURIComponent(assignmentPublicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (apiSucceeded(res)) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
