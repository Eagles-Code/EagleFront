import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  PartnerContactCreatePayload,
  PartnerContactDetailDto,
  PartnerContactUpdatePayload,
  PartnerSubResourceListQuery,
} from '../models/partner.model';
import { extractCreatedPublicId, normalizePartnerContact, normalizePartnerContactList } from './partner-dto-normalize';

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
export class PartnerContactsService {
  private readonly http = inject(HttpClient);

  private path(partnerPublicId: string): string {
    return `partners/${encodeURIComponent(partnerPublicId)}/contacts`;
  }

  list(partnerPublicId: string, query: PartnerSubResourceListQuery = {}): Observable<PartnerContactDetailDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(this.path(partnerPublicId), { params: listParams(query) })
      .pipe(map((res) => normalizePartnerContactList(extractApiList(res))));
  }

  get(partnerPublicId: string, contactPublicId: string): Observable<PartnerContactDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.path(partnerPublicId)}/${encodeURIComponent(contactPublicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePartnerContact(raw)));
  }

  create(partnerPublicId: string, body: PartnerContactCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(this.path(partnerPublicId), {
        NameAr: body.nameAr,
        NameEn: body.nameEn,
        IsPrimary: body.isPrimary ?? false,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing contact id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(partnerPublicId: string, contactPublicId: string, body: PartnerContactUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.path(partnerPublicId)}/${encodeURIComponent(contactPublicId)}`, {
        NameAr: body.nameAr,
        NameEn: body.nameEn,
        IsPrimary: body.isPrimary,
      })
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  delete(partnerPublicId: string, contactPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.path(partnerPublicId)}/${encodeURIComponent(contactPublicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (apiSucceeded(res)) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
