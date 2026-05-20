import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { SafeLedgerLookupDto } from '../models/ledger-dimension.model';
import { normalizeSafeLedgerLookup } from './treasury-dimension-dto-normalize';

@Injectable({ providedIn: 'root' })
export class SafesLookupService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/safes';

  lookup(branchPublicId?: string | null, includeInactive = false): Observable<SafeLedgerLookupDto[]> {
    let params = new HttpParams().set('IncludeInactive', String(includeInactive));
    const branch = branchPublicId?.trim();
    if (branch) {
      params = params.set('BranchPublicId', branch);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeSafeLedgerLookup(row))),
    );
  }
}
