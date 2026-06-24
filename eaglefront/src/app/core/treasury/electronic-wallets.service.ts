import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  ElectronicWalletCreatePayload,
  ElectronicWalletDetailDto,
  ElectronicWalletListItemDto,
  ElectronicWalletUpdatePayload,
  ElectronicWalletsListQuery,
  NextElectronicWalletCodeDto,
} from '../models/electronic-wallet.model';
import {
  extractCreatedElectronicWalletPublicId,
  normalizeElectronicWalletDetail,
  normalizeNextElectronicWalletCode,
  normalizePagedElectronicWalletResult,
} from './electronic-wallet-dto-normalize';

function toCreateBody(p: ElectronicWalletCreatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    CurrencyPublicId: p.currencyPublicId,
    OpeningBalance: p.openingBalance ?? 0,
  };
}

function toUpdateBody(p: ElectronicWalletUpdatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class ElectronicWalletsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/electronic-wallets';

  listPaged(query: ElectronicWalletsListQuery): Observable<PagedResult<ElectronicWalletListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    if (query.includeInactive !== undefined && query.includeInactive !== null) {
      params = params.set('IncludeInactive', String(query.includeInactive));
    }
    return this.http.get<ApiResponse<unknown>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePagedElectronicWalletResult(raw)),
    );
  }

  getNextCode(): Observable<NextElectronicWalletCodeDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/next-code`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeNextElectronicWalletCode(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<ElectronicWalletDetailDto> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map(unwrapApiResponse), map((raw) => normalizeElectronicWalletDetail(raw)));
  }

  create(body: ElectronicWalletCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedElectronicWalletPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing electronic wallet id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: ElectronicWalletUpdatePayload): Observable<void> {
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
