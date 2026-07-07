import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse, unwrapVoidApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ChangePipelineStagePayload,
  OpportunityCreatePayload,
  OpportunityDetailDto,
  OpportunityListItemDto,
  OpportunityTimelineDto,
  OpportunityUpdatePayload,
  OpportunitiesListQuery,
  PipelineBoardDto,
} from './crm-opportunity.model';
import {
  extractCreatedPublicId,
  normalizeOpportunityDetail,
  normalizeOpportunityTimeline,
  normalizePagedOpportunityResult,
  normalizePipelineBoard,
} from './crm-opportunities-dto-normalize';

function toOpportunityBody(p: OpportunityCreatePayload | OpportunityUpdatePayload): Record<string, unknown> {
  const body: Record<string, unknown> = {
    Title: p.title,
    PartnerPublicId: p.partnerPublicId,
    OwnerSalesRepresentativePublicId: p.ownerSalesRepresentativePublicId ?? null,
    PipelineStagePublicId: p.pipelineStagePublicId,
    ExpectedCloseDate: p.expectedCloseDate ?? null,
    EstimatedValue: p.estimatedValue,
    Probability: p.probability ?? null,
    CurrencyPublicId: p.currencyPublicId ?? null,
    Notes: p.notes ?? null,
  };
  if ('rowVersion' in p && p.rowVersion) {
    body['RowVersion'] = p.rowVersion;
  }
  return body;
}

@Injectable({ providedIn: 'root' })
export class CrmOpportunitiesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'crm/opportunities';

  listPaged(query: OpportunitiesListQuery): Observable<PagedResult<OpportunityListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.status != null) {
      params = params.set('Status', String(query.status));
    }
    if (query.partnerPublicId?.trim()) {
      params = params.set('PartnerPublicId', query.partnerPublicId.trim());
    }
    if (query.ownerSalesRepresentativePublicId?.trim()) {
      params = params.set('OwnerSalesRepresentativePublicId', query.ownerSalesRepresentativePublicId.trim());
    }
    if (query.pipelineStagePublicId?.trim()) {
      params = params.set('PipelineStagePublicId', query.pipelineStagePublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedOpportunityResult(raw)),
    );
  }

  getBoard(query: {
    status?: number | null;
    ownerSalesRepresentativePublicId?: string | null;
  } = {}): Observable<PipelineBoardDto> {
    let params = new HttpParams();
    if (query.status != null) {
      params = params.set('Status', String(query.status));
    }
    if (query.ownerSalesRepresentativePublicId?.trim()) {
      params = params.set('OwnerSalesRepresentativePublicId', query.ownerSalesRepresentativePublicId.trim());
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/board`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePipelineBoard(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<OpportunityDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeOpportunityDetail(raw)));
  }

  getTimeline(publicId: string): Observable<OpportunityTimelineDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/timeline`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeOpportunityTimeline(raw)));
  }

  create(body: OpportunityCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toOpportunityBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing opportunity id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: OpportunityUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, {
        PublicId: publicId,
        ...toOpportunityBody(body),
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  changeStage(publicId: string, payload: ChangePipelineStagePayload): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/change-stage`, {
        PipelineStagePublicId: payload.pipelineStagePublicId,
        Probability: payload.probability ?? null,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  markWon(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/won`, {})
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  markLost(publicId: string, lostReason?: string | null): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/lost`, {
        LostReason: lostReason ?? null,
      })
      .pipe(map((res) => unwrapVoidApiResponse(res)));
  }

  convertToQuotation(
    publicId: string,
    body: {
      branchPublicId: string;
      customerPartnerPublicId: string;
      currencyPublicId: string;
      estimatedValue: number;
      notes?: string | null;
    },
  ): Observable<string> {
    const today = new Date();
    const validUntil = new Date(today);
    validUntil.setDate(validUntil.getDate() + 30);
    const value = body.estimatedValue;
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/convert-quotation`, {
        BranchPublicId: body.branchPublicId,
        WarehousePublicId: null,
        CustomerPartnerPublicId: body.customerPartnerPublicId,
        CurrencyPublicId: body.currencyPublicId,
        PriceListPublicId: null,
        QuotationDate: today.toISOString(),
        ValidUntil: validUntil.toISOString(),
        NotesAr: body.notes ?? null,
        NotesEn: body.notes ?? null,
        ExchangeRate: 1,
        SubTotal: value,
        DiscountType: null,
        DiscountValue: 0,
        DiscountAmount: 0,
        TaxAmount: 0,
        ExtraAmount: 0,
        NetTotal: value,
        Lines: [],
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing quotation id in response', null, null);
          }
          return id;
        }),
      );
  }
}
