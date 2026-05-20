import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { BankAccountLedgerLookupDto } from '../models/ledger-dimension.model';
import { normalizeBankAccountLedgerLookup } from './treasury-dimension-dto-normalize';

@Injectable({ providedIn: 'root' })
export class BankAccountsLookupService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/bank-accounts';

  lookup(includeInactive = false): Observable<BankAccountLedgerLookupDto[]> {
    const params = new HttpParams().set('IncludeInactive', String(includeInactive));
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeBankAccountLedgerLookup(row))),
    );
  }
}
