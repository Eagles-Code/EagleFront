import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ChequeDetailDto,
  ChequeListItemDto,
  ChequeSettlementPayload,
  ChequesListQuery,
} from '../models/cheque.model';
import {
  normalizeChequeDetail,
  normalizePagedChequeResult,
} from './cheque-dto-normalize';

function toSettlementBody(p: ChequeSettlementPayload): Record<string, unknown> {
  return {
    BankAccountPublicId: p.bankAccountPublicId,
    SettlementDate: p.settlementDate,
  };
}

@Injectable({ providedIn: 'root' })
export class ChequesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/cheques';

  listPaged(query: ChequesListQuery): Observable<PagedResult<ChequeListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.direction != null) {
      params = params.set('Direction', String(query.direction));
    }
    if (query.status != null) {
      params = params.set('Status', String(query.status));
    }
    const fromUtc = query.fromUtc?.trim();
    if (fromUtc) {
      params = params.set('FromUtc', fromUtc);
    }
    const toUtc = query.toUtc?.trim();
    if (toUtc) {
      params = params.set('ToUtc', toUtc);
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedChequeResult(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<ChequeDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeChequeDetail(raw)));
  }

  deposit(publicId: string, body: ChequeSettlementPayload): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(publicId)}/deposit`,
        toSettlementBody(body),
      )
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  clear(publicId: string, body: ChequeSettlementPayload): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(publicId)}/clear`,
        toSettlementBody(body),
      )
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }
}
