import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  BankAccountCreatePayload,
  BankAccountDetailDto,
  BankAccountListItemDto,
  BankAccountUpdatePayload,
  BankAccountsListQuery,
  NextBankAccountCodeDto,
} from '../models/bank-account.model';
import {
  extractCreatedBankAccountPublicId,
  normalizeBankAccountDetail,
  normalizeNextBankAccountCode,
  normalizePagedBankAccountResult,
} from './bank-account-dto-normalize';

function toBankAccountCreateBody(p: BankAccountCreatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    CurrencyPublicId: p.currencyPublicId,
    OpeningBalance: p.openingBalance ?? 0,
  };
}

function toBankAccountUpdateBody(p: BankAccountUpdatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class BankAccountsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/bank-accounts';

  /** `GET /api/treasury/bank-accounts` — requires `Treasury.Bank.View`. */
  listPaged(query: BankAccountsListQuery): Observable<PagedResult<BankAccountListItemDto>> {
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
      map((raw) => normalizePagedBankAccountResult(raw)),
    );
  }

  /**
   * `GET /api/treasury/bank-accounts/next-code` — preview next code (does not reserve).
   * Requires `Treasury.Bank.View`. Organization-level sequence (no branch).
   */
  getNextCode(): Observable<NextBankAccountCodeDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/next-code`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeNextBankAccountCode(raw)),
    );
  }

  /** `GET /api/treasury/bank-accounts/{publicId}` */
  getByPublicId(publicId: string): Observable<BankAccountDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeBankAccountDetail(raw)));
  }

  /** `POST /api/treasury/bank-accounts` */
  create(body: BankAccountCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toBankAccountCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedBankAccountPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing bank account id in response', null, null);
        }
        return id;
      }),
    );
  }

  /** `PUT /api/treasury/bank-accounts/{publicId}` */
  update(publicId: string, body: BankAccountUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toBankAccountUpdateBody(body))
      .pipe(
        map((res) => {
          if (res.succeeded) {
            return;
          }
          throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
        }),
      );
  }

  /** `DELETE /api/treasury/bank-accounts/{publicId}` */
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
