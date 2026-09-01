import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ConvertLeadPayload,
  LeadCreatePayload,
  LeadDetailDto,
  LeadListItemDto,
  LeadTimelineDto,
  LeadUpdatePayload,
  LeadsListQuery,
} from './crm-lead.model';
import {
  extractCreatedPublicId,
  normalizeLeadDetail,
  normalizeLeadTimeline,
  normalizePagedLeadResult,
} from './crm-leads-dto-normalize';

function toLeadBody(p: LeadCreatePayload | LeadUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    Phone: p.phone ?? null,
    Email: p.email ?? null,
    SourceType: p.sourceType,
    OwnerSalesRepresentativePublicId: p.ownerSalesRepresentativePublicId ?? null,
    ExpectedValue: p.expectedValue ?? null,
    Notes: p.notes ?? null,
    Priority: p.priority ?? null,
    Tags: p.tags ?? null,
    FirstContactDate: p.firstContactDate ?? null,
    LastContactDate: p.lastContactDate ?? null,
    NextFollowUpDate: p.nextFollowUpDate ?? null,
  };
  if ('rowVersion' in p && p.rowVersion) {
    body['RowVersion'] = p.rowVersion;
  }
  return body;
}

@Injectable({ providedIn: 'root' })
export class CrmLeadsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'crm/leads';

  listPaged(query: LeadsListQuery): Observable<PagedResult<LeadListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.search?.trim()) {
      params = params.set('Search', query.search.trim());
    }
    if (query.status != null) {
      params = params.set('Status', String(query.status));
    }
    if (query.sourceType != null) {
      params = params.set('SourceType', String(query.sourceType));
    }
    if (query.ownerSalesRepresentativePublicId?.trim()) {
      params = params.set('OwnerSalesRepresentativePublicId', query.ownerSalesRepresentativePublicId.trim());
    }
    if (query.followUpFromUtc?.trim()) {
      params = params.set('FollowUpFromUtc', query.followUpFromUtc.trim());
    }
    if (query.followUpToUtc?.trim()) {
      params = params.set('FollowUpToUtc', query.followUpToUtc.trim());
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedLeadResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<LeadDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeLeadDetail(raw)));
  }

  getTimeline(publicId: string): Observable<LeadTimelineDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/timeline`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeLeadTimeline(raw)));
  }

  create(body: LeadCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toLeadBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing lead id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: LeadUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, {
        PublicId: publicId,
        ...toLeadBody(body),
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  assign(publicId: string, ownerSalesRepresentativePublicId: string | null): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/assign`, {
        OwnerSalesRepresentativePublicId: ownerSalesRepresentativePublicId,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  qualify(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/qualify`, {})
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  markLost(publicId: string, lostReason?: string | null): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/mark-lost`, {
        LostReason: lostReason ?? null,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  convert(publicId: string, payload: ConvertLeadPayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/convert`, {
        CreateNewPartner: payload.createNewPartner,
        ExistingPartnerPublicId: payload.existingPartnerPublicId ?? null,
        PartnerType: payload.partnerType ?? null,
        NameAr: payload.nameAr ?? null,
        NameEn: payload.nameEn ?? null,
        CountryPublicId: payload.countryPublicId ?? null,
        LedgerAccountPublicId: payload.ledgerAccountPublicId ?? null,
        LedgerCurrencyPublicId: payload.ledgerCurrencyPublicId ?? null,
        CreditLimit: payload.creditLimit ?? null,
        OpeningBalance: payload.openingBalance ?? null,
        OpeningBalanceType: payload.openingBalanceType ?? null,
        OpeningBalanceDate: payload.openingBalanceDate ?? null,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => extractCreatedPublicId(raw) || publicId),
      );
  }
}
