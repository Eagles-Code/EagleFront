import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  PartnerAddressCreatePayload,
  PartnerAddressDetailDto,
  PartnerAddressUpdatePayload,
  PartnerSubResourceListQuery,
} from '../models/partner.model';
import { extractCreatedPublicId, normalizePartnerAddress, normalizePartnerAddressList } from './partner-dto-normalize';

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
export class PartnerAddressesService {
  private readonly http = inject(HttpClient);

  private path(partnerPublicId: string): string {
    return `partners/${encodeURIComponent(partnerPublicId)}/addresses`;
  }

  list(partnerPublicId: string, query: PartnerSubResourceListQuery = {}): Observable<PartnerAddressDetailDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(this.path(partnerPublicId), { params: listParams(query) })
      .pipe(map((res) => normalizePartnerAddressList(extractApiList(res))));
  }

  get(partnerPublicId: string, addressPublicId: string): Observable<PartnerAddressDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.path(partnerPublicId)}/${encodeURIComponent(addressPublicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizePartnerAddress(raw)));
  }

  create(partnerPublicId: string, body: PartnerAddressCreatePayload): Observable<string> {
    return this.http
      .post<ApiResponse<unknown>>(this.path(partnerPublicId), {
        CountryPublicId: body.countryPublicId ?? null,
        IsDefault: body.isDefault ?? false,
      })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing address id in response', null, null);
          }
          return id;
        }),
      );
  }

  update(partnerPublicId: string, addressPublicId: string, body: PartnerAddressUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.path(partnerPublicId)}/${encodeURIComponent(addressPublicId)}`, {
        CountryPublicId: body.countryPublicId ?? null,
        IsDefault: body.isDefault,
      })
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  delete(partnerPublicId: string, addressPublicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.path(partnerPublicId)}/${encodeURIComponent(addressPublicId)}`)
      .pipe(map((res) => this.ensureSucceeded(res)));
  }

  private ensureSucceeded(res: ApiResponse<unknown>): void {
    if (apiSucceeded(res)) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
