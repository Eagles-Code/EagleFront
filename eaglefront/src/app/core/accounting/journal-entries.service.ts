import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import { ApiBusinessError } from '../errors/api-business.error';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type {
  JournalEntriesListQuery,
  JournalEntryDetailDto,
  JournalEntryListItemDto,
  JournalEntryUpsertPayload,
} from '../models/journal-entry.model';
import {
  extractCreatedPublicId,
  normalizeJournalEntryDetail,
  normalizePagedJournalEntryItems,
} from './journal-entry-dto-normalize';

function toJournalEntryBody(p: JournalEntryUpsertPayload): Record<string, unknown> {
  return {
    BranchPublicId: p.branchPublicId,
    EntryDate: p.entryDate,
    Lines: p.lines.map((line) => ({
      AccountPublicId: line.accountPublicId,
      Debit: line.debit,
      Credit: line.credit,
      CurrencyPublicId: line.currencyPublicId,
      ExchangeRate: line.exchangeRate,
      PartnerPublicId: line.partnerPublicId ?? null,
      SafePublicId: line.safePublicId ?? null,
      BankAccountPublicId: line.bankAccountPublicId ?? null,
      CostCenterPublicId: line.costCenterPublicId ?? null,
    })),
  };
}

@Injectable({ providedIn: 'root' })
export class JournalEntriesService {
  private readonly http = inject(HttpClient);
  private readonly base = 'accounting/journal-entries';

  listPaged(query: JournalEntriesListQuery): Observable<PagedResult<JournalEntryListItemDto>> {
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
    if (query.branchPublicId?.trim()) {
      params = params.set('BranchPublicId', query.branchPublicId.trim());
    }
    if (query.status !== undefined && query.status !== null) {
      params = params.set('Status', String(query.status));
    }
    if (query.fromDate?.trim()) {
      params = params.set('FromDate', query.fromDate.trim());
    }
    if (query.toDate?.trim()) {
      params = params.set('ToDate', query.toDate.trim());
    }
    return this.http.get<ApiResponse<PagedResult<unknown>>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((pr) => normalizePagedJournalEntryItems(pr) as PagedResult<JournalEntryListItemDto>),
    );
  }

  getByPublicId(publicId: string): Observable<JournalEntryDetailDto> {
    return this.http.get<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeJournalEntryDetail(raw)),
    );
  }

  create(body: JournalEntryUpsertPayload): Observable<string> {
    return this.http.post<ApiResponse<unknown>>(this.base, toJournalEntryBody(body)).pipe(
      map(unwrapApiResponse),
      map((raw) => {
        const id = extractCreatedPublicId(raw);
        if (!id) {
          throw new ApiBusinessError('Missing journal entry id in response', null, null);
        }
        return id;
      }),
    );
  }

  update(publicId: string, body: JournalEntryUpsertPayload): Observable<void> {
    return this.http
      .put<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`, toJournalEntryBody(body))
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  delete(publicId: string): Observable<void> {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}`)
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  post(publicId: string): Observable<void> {
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/post`, {})
      .pipe(map((res) => this.assertSucceeded(res)));
  }

  reverse(publicId: string, entryDate?: string): Observable<string> {
    const body: Record<string, unknown> = {};
    if (entryDate?.trim()) {
      body['EntryDate'] = entryDate.trim();
    }
    return this.http
      .post<ApiResponse<unknown>>(`${this.base}/${encodeURIComponent(publicId)}/reverse`, body)
      .pipe(
        map(unwrapApiResponse),
        map((raw) => {
          const id = extractCreatedPublicId(raw);
          if (!id) {
            throw new ApiBusinessError('Missing reversal entry id in response', null, null);
          }
          return id;
        }),
      );
  }

  private assertSucceeded(res: ApiResponse<unknown>): void {
    if (res.succeeded) {
      return;
    }
    throw new ApiBusinessError(res.message ?? 'Request failed', res.validationErrors, res.errors);
  }
}
