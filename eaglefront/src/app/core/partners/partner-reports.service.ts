import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  extractPartnerBalanceReportLines,
  normalizePartnerBalanceReportRow,
} from './partner-report-dto-normalize';

@Injectable({ providedIn: 'root' })
export class PartnerReportsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'reports/partners';

  /** Merged partner balances from customer + supplier reports keyed by partner public id. */
  getBalanceMap(branchPublicId: string): Observable<Map<string, number>> {
    const params = new HttpParams().set('branchPublicId', branchPublicId.trim());
    return forkJoin({
      customers: this.http
        .get<ApiResponse<unknown>>(`${this.base}/customer-balances`, { params })
        .pipe(
          map((res) => extractPartnerBalanceReportLines(unwrapApiResponse(res))),
          catchError(() => of([])),
        ),
      suppliers: this.http
        .get<ApiResponse<unknown>>(`${this.base}/supplier-balances`, { params })
        .pipe(
          map((res) => extractPartnerBalanceReportLines(unwrapApiResponse(res))),
          catchError(() => of([])),
        ),
    }).pipe(
      map(({ customers, suppliers }) => {
        const balanceMap = new Map<string, number>();
        for (const raw of [...customers, ...suppliers]) {
          const row = normalizePartnerBalanceReportRow(raw);
          const id = normalizeGuidString(row.partnerPublicId) || row.partnerPublicId;
          if (!id) {
            continue;
          }
          const existing = balanceMap.get(id) ?? 0;
          balanceMap.set(id, existing + row.balance);
        }
        return balanceMap;
      }),
    );
  }
}
