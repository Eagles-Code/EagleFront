import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { ElectronicWalletLedgerLookupDto } from '../models/ledger-dimension.model';
import { normalizeElectronicWalletLedgerLookup } from './treasury-dimension-dto-normalize';

@Injectable({ providedIn: 'root' })
export class ElectronicWalletsLookupService {
  private readonly http = inject(HttpClient);
  private readonly base = 'treasury/electronic-wallets';

  lookup(includeInactive = false): Observable<ElectronicWalletLedgerLookupDto[]> {
    const params = new HttpParams().set('IncludeInactive', String(includeInactive));
    return this.http.get<ApiResponse<unknown>>(`${this.base}/lookup`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) =>
        (Array.isArray(raw) ? raw : []).map((row) => normalizeElectronicWalletLedgerLookup(row)),
      ),
    );
  }
}
