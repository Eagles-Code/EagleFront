import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type { GeneralLedgerRowDto, TrialBalanceRowDto } from '../models/account.model';
import type { CostCenterActivityReportDto } from '../models/cost-center.model';
import { normalizeGeneralLedgerRow, normalizeTrialBalanceRow } from './account-dto-normalize';
import { normalizeCostCenterActivityReport } from './cost-center-dto-normalize';

@Injectable({ providedIn: 'root' })
export class AccountingReportsService {
  private readonly http = inject(HttpClient);
  private readonly base = 'accounting/reports';

  getCostCenterActivity(
    branchPublicId: string,
    from: string,
    to: string,
  ): Observable<CostCenterActivityReportDto> {
    const params = new HttpParams()
      .set('branchPublicId', branchPublicId)
      .set('from', from)
      .set('to', to);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/cost-center-activity`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeCostCenterActivityReport(raw)),
    );
  }

  getTrialBalance(branchPublicId: string, asOf: string): Observable<TrialBalanceRowDto[]> {
    const params = new HttpParams().set('branchPublicId', branchPublicId).set('asOf', asOf);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/trial-balance`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeTrialBalanceRow(row))),
    );
  }

  getGeneralLedger(
    branchPublicId: string,
    from: string,
    to: string,
    accountPublicId?: string | null,
  ): Observable<GeneralLedgerRowDto[]> {
    let params = new HttpParams()
      .set('branchPublicId', branchPublicId)
      .set('from', from)
      .set('to', to);
    const accountId = accountPublicId?.trim();
    if (accountId) {
      params = params.set('accountPublicId', accountId);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/general-ledger`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeGeneralLedgerRow(row))),
    );
  }
}
