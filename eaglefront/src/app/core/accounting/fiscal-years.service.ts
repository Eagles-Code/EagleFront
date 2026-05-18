import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { extractApiList, unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  AccountingPeriodListItemDto,
  FiscalYearCreatePayload,
  FiscalYearDetailDto,
  FiscalYearFinancialSummaryDto,
  FiscalYearListItemDto,
  FiscalYearOperationStatsDto,
  FiscalYearUpdatePayload,
  FiscalYearsListQuery,
  PeriodChangeLogItemDto,
  PeriodChangeLogQuery,
  PeriodPrintDto,
  TrialBalanceDto,
  TrialBalancePrintDto,
} from '../models/fiscal-year.model';
import {
  extractCreatedPublicId,
  normalizeAccountingPeriodListItem,
  normalizeFinancialSummary,
  normalizeFiscalYearDetail,
  normalizeOperationStats,
  normalizePagedFiscalYearItems,
  normalizePagedPeriodChangeLogItems,
  normalizePeriodPrint,
  normalizeTrialBalance,
  normalizeTrialBalancePrint,
} from './fiscal-year-dto-normalize';

export class NoActiveFiscalYearError extends Error {
  override readonly name = 'NoActiveFiscalYearError';
}

function toFiscalYearBody(p: FiscalYearCreatePayload | FiscalYearUpdatePayload): Record<string, unknown> {
  return {
    NameAr: p.nameAr,
    NameEn: p.nameEn,
    StartDate: p.startDate,
    EndDate: p.endDate,
  };
}

@Injectable({ providedIn: 'root' })
export class FiscalYearsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'accounting/fiscal-years';

  listPaged(query: FiscalYearsListQuery): Observable<PagedResult<FiscalYearListItemDto>> {
    let params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    const s = query.search?.trim();
    if (s) {
      params = params.set('Search', s);
    }
    if (query.sortBy?.trim()) {
      params = params.set('SortBy', query.sortBy.trim());
    }
    if (query.descending !== undefined && query.descending !== null) {
      params = params.set('Descending', String(query.descending));
    }
    return this.http.get<ApiResponse<PagedResult<unknown>>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((pr) => normalizePagedFiscalYearItems(pr) as PagedResult<FiscalYearListItemDto>),
    );
  }

  /** `GET /api/accounting/fiscal-years/current` */
  getCurrent(): Observable<FiscalYearDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/current`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeFiscalYearDetail(raw)),
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          return throwError(() => new NoActiveFiscalYearError());
        }
        return throwError(() => err);
      }),
    );
  }

  getByPublicId(publicId: string): Observable<FiscalYearDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeFiscalYearDetail(raw)),
    );
  }

  create(body: FiscalYearCreatePayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toFiscalYearBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing fiscal year id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: FiscalYearUpdatePayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toFiscalYearBody(body))
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  close(publicId: string): Observable<void> {
    return this.postVoid(`${this.base}/${encodeURIComponent(publicId)}/close`);
  }

  reopen(publicId: string): Observable<void> {
    return this.postVoid(`${this.base}/${encodeURIComponent(publicId)}/reopen`);
  }

  listPeriods(fiscalYearPublicId: string): Observable<AccountingPeriodListItemDto[]> {
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(fiscalYearPublicId)}/periods`)
      .pipe(
        map((res) => extractApiList<unknown>(res)),
        map((rows) => rows.map((row) => normalizeAccountingPeriodListItem(row))),
      );
  }

  closePeriod(fiscalYearPublicId: string, periodPublicId: string): Observable<void> {
    return this.postVoid(
      `${this.base}/${encodeURIComponent(fiscalYearPublicId)}/periods/${encodeURIComponent(periodPublicId)}/close`,
    );
  }

  reopenPeriod(fiscalYearPublicId: string, periodPublicId: string): Observable<void> {
    return this.postVoid(
      `${this.base}/${encodeURIComponent(fiscalYearPublicId)}/periods/${encodeURIComponent(periodPublicId)}/reopen`,
    );
  }

  getFinancialSummary(fiscalYearPublicId: string, branchPublicId: string): Observable<FiscalYearFinancialSummaryDto> {
    const params = new HttpParams().set('branchPublicId', branchPublicId);
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(fiscalYearPublicId)}/financial-summary`, {
        params,
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeFinancialSummary(raw)));
  }

  getOperationStats(fiscalYearPublicId: string, branchPublicId: string): Observable<FiscalYearOperationStatsDto> {
    const params = new HttpParams().set('branchPublicId', branchPublicId);
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(fiscalYearPublicId)}/operation-stats`, {
        params,
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeOperationStats(raw)));
  }

  getTrialBalance(
    fiscalYearPublicId: string,
    branchPublicId: string,
    asOf?: string | null,
  ): Observable<TrialBalanceDto> {
    let params = new HttpParams().set('branchPublicId', branchPublicId);
    if (asOf?.trim()) {
      params = params.set('asOf', asOf.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(fiscalYearPublicId)}/trial-balance`, { params })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeTrialBalance(raw)));
  }

  getTrialBalancePrint(
    fiscalYearPublicId: string,
    branchPublicId: string,
    asOf?: string | null,
    layout = 'default',
  ): Observable<TrialBalancePrintDto> {
    let params = new HttpParams().set('branchPublicId', branchPublicId).set('layout', layout);
    if (asOf?.trim()) {
      params = params.set('asOf', asOf.trim());
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(fiscalYearPublicId)}/trial-balance/print`, {
        params,
      })
      .pipe(map(unwrapApiResponse), map((raw) => normalizeTrialBalancePrint(raw)));
  }

  getPeriodChangeLog(
    fiscalYearPublicId: string,
    query: PeriodChangeLogQuery,
  ): Observable<PagedResult<PeriodChangeLogItemDto>> {
    const params = new HttpParams()
      .set('PageNumber', String(query.pageNumber))
      .set('PageSize', String(query.pageSize));
    return this.http
      .get<ApiResponse<PagedResult<unknown>>>(
        `${this.base}/${encodeURIComponent(fiscalYearPublicId)}/period-change-log`,
        { params },
      )
      .pipe(
        map(unwrapApiResponse),
        map((pr) => normalizePagedPeriodChangeLogItems(pr) as PagedResult<PeriodChangeLogItemDto>),
      );
  }

  getPeriodPrint(
    fiscalYearPublicId: string,
    periodPublicId: string,
    layout = 'default',
  ): Observable<PeriodPrintDto> {
    const params = new HttpParams().set('layout', layout);
    return this.http
      .get<ApiResponse<unknown>>(
        `${this.base}/${encodeURIComponent(fiscalYearPublicId)}/periods/${encodeURIComponent(periodPublicId)}/print`,
        { params },
      )
      .pipe(map(unwrapApiResponse), map((raw) => normalizePeriodPrint(raw)));
  }

  private postVoid(path: string): Observable<void> {
    return this.http.post<ApiResponse<unknown>>(path, {}).pipe(map((res) => this.assertSucceeded(res)));
  }

  private assertSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
