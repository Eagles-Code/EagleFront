import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse, PagedResult } from '../models/api-response.model';
import type { PartnerLedgerRowDto } from '../models/ledger-dimension.model';
import { normalizePartnerLedgerRow } from './partner-dto-normalize';

const JOURNAL_PARTNER_PAGE_SIZE = 500;

@Injectable({ providedIn: 'root' })
export class PartnersForJournalService {
  private readonly http = inject(HttpClient);
  private readonly base = 'partners';

  /** Paginated list used as partner directory for journal line dimensions. */
  listForJournal(): Observable<PartnerLedgerRowDto[]> {
    const params = new HttpParams()
      .set('PageNumber', '1')
      .set('PageSize', String(JOURNAL_PARTNER_PAGE_SIZE))
      .set('IncludeInactive', 'false');
    return this.http.get<ApiResponse<PagedResult<unknown>>>(this.base, { params }).pipe(
      map(unwrapApiResponse),
      map((pr) => (Array.isArray(pr?.items) ? pr.items : []).map((row) => normalizePartnerLedgerRow(row))),
    );
  }
}
