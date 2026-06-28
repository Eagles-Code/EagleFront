import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  PartnerCreatePayload,
  PartnerDetailDto,
  PartnerListItemDto,
  PartnerLookupItem,
  PartnerUpdatePayload,
  PartnersListQuery,
  PartnersParentsLookupQuery,
} from '../models/partner.model';
import {
  extractCreatedPublicId,
  normalizePartnerDetail,
  normalizePartnerLookupList,
  normalizePagedPartnerResult,
} from './partner-dto-normalize';

function apiSucceeded(res: ApiResponse<unknown>): boolean {
  const r = res as ApiResponse<unknown> & { Succeeded?: boolean };
  return r.succeeded === true || r.Succeeded === true;
}

function toPartnerBody(p: PartnerCreatePayload | PartnerUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    PartnerType: p.partnerType,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    CountryPublicId: p.countryPublicId ?? null,
    CreditLimit: p.creditLimit ?? 0,
    OpeningBalance: p.openingBalance ?? 0,
    OpeningBalanceType: p.openingBalanceType ?? 1,
    OpeningBalanceDate: p.openingBalanceDate ?? null,
  };
  if ('code' in p) {
    body['Code'] = p.code;
    body['IsActive'] = p.isActive;
  } else {
    body['LedgerAccountPublicId'] = p.ledgerAccountPublicId ?? null;
    body['LedgerCurrencyPublicId'] = p.ledgerCurrencyPublicId ?? null;
  }
  return body;
}

@Injectable({ providedIn: 'root' })
export class PartnersService {
  private readonly http = inject(HttpClient);
  private readonly base = 'partners';

  listPaged(query: PartnersListQuery): Observable<PagedResult<PartnerListItemDto>> {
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
    if (query.partnerType !== undefined && query.partnerType !== null) {
      params = params.set('PartnerType', String(query.partnerType));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedPartnerResult(raw)),
    );
  }

  lookupParents(query: PartnersParentsLookupQuery = {}): Observable<PartnerLookupItem[]> {
    let params = new HttpParams();
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    if (query.partnerType !== undefined && query.partnerType !== null) {
      params = params.set('PartnerType', String(query.partnerType));
    }
    if (query.excludePartnerPublicId?.trim()) {
      params = params.set('ExcludePartnerPublicId', query.excludePartnerPublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup/parents`, { params }).pipe(
      map((res) => normalizePartnerLookupList(extractApiList(res))),
    );
  }

  getByPublicId(publicId: string): Observable<PartnerDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePartnerDetail(raw)),
    );
  }

  create(body: PartnerCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toPartnerBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing partner id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: PartnerUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toPartnerBody(body))
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (apiSucceeded(res)) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
