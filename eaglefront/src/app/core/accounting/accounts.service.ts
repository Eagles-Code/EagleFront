import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse } from '../models/api-response.model';
import type {
  AccountChartRowDto,
  AccountCreatePayload,
  AccountDetailDto,
  AccountLookupDto,
  AccountUpdatePayload,
  FixedAssetAccountNetBalanceDto,
  NextAccountCodeDto,
} from '../models/account.model';
import {
  extractCreatedPublicId,
  normalizeAccountChartRow,
  normalizeAccountDetail,
  normalizeAccountLookup,
  normalizeFixedAssetAccountNetBalance,
  normalizeNextAccountCode,
} from './account-dto-normalize';

function toCreateBody(p: AccountCreatePayload): Record<string, unknown> {
  return {
    ParentAccountPublicId: p.parentAccountPublicId,
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    AccountType: p.accountType,
    Nature: p.nature,
    IsLeaf: p.isLeaf,
    AllowPosting: p.allowPosting,
    IsControlAccount: p.isControlAccount,
    CurrencyPublicId: p.currencyPublicId,
  };
}

function toUpdateBody(p: AccountUpdatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    AccountType: p.accountType,
    Nature: p.nature,
    IsLeaf: p.isLeaf,
    AllowPosting: p.allowPosting,
    IsControlAccount: p.isControlAccount,
    ClearCurrency: p.clearCurrency,
    CurrencyPublicId: p.currencyPublicId,
    IsActive: p.isActive,
  };
}

@Injectable({ providedIn: 'root' })
export class AccountsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'accounting/accounts';

  getChart(includeInactive = false): Observable<AccountChartRowDto[]> {
    const params = new HttpParams().set('IncludeInactive', String(includeInactive));
    return this.http.get<ApiResponse<unknown>>(`${this.base}/chart`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeAccountChartRow(row))),
    );
  }

  getFixedAssetNetBalances(branchPublicId: string, asOfDate: string): Observable<FixedAssetAccountNetBalanceDto[]> {
    const params = new HttpParams().set('BranchPublicId', branchPublicId).set('AsOfDate', asOfDate);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/fixed-asset-net-balances`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeFixedAssetAccountNetBalance(row))),
    );
  }

  lookup(postingOnly = true, includeInactive = false): Observable<AccountLookupDto[]> {
    const params = new HttpParams()
      .set('PostingOnly', String(postingOnly))
      .set('IncludeInactive', String(includeInactive));
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeAccountLookup(row))),
    );
  }

  getNextCode(isLeaf: boolean, parentAccountPublicId?: string | null): Observable<NextAccountCodeDto> {
    let params = new HttpParams().set('IsLeaf', String(isLeaf));
    const parent = parentAccountPublicId?.trim();
    if (parent) {
      params = params.set('ParentAccountPublicId', parent);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/next-code`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeNextAccountCode(raw)),
    );
  }

  getByPublicId(publicId: string): Observable<AccountDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeAccountDetail(raw)),
    );
  }

  create(body: AccountCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toCreateBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing account id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: AccountUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toUpdateBody(body))
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  private assertSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
