import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { unwrapApiResponse } from '../api/unwrap-api-response';
import type { ApiResponse } from '../models/api-response.model';
import type {
  AccountStatementDetailReportDto,
  AccountStatementSummaryReportDto,
  GeneralLedgerRowDto,
  TrialBalanceRowDto,
} from '../models/account.model';
import type {
  BalanceSheetDto,
  IncomeStatementDto,
  SimpleCashFlowDto,
  BudgetSummaryReportDto,
  PartnerLedgerReportDto,
  QuarterlyFinancialSummaryReportDto,
} from '../models/accounting-report.model';
import type { CostCenterActivityReportDto } from '../models/cost-center.model';
import {
  normalizeAccountStatementDetailReport,
  normalizeAccountStatementSummaryReport,
  normalizeGeneralLedgerRow,
  normalizeTrialBalanceRow,
} from './account-dto-normalize';
import {
  normalizeBalanceSheet,
  normalizeIncomeStatement,
  normalizeSimpleCashFlow,
  normalizeBudgetSummaryReport,
  normalizePartnerLedgerReport,
  normalizeQuarterlyFinancialSummaryReport,
} from './accounting-report-dto-normalize';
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

  getTrialBalance(
    branchPublicId: string,
    asOf: string,
    costCenterPublicId?: string | null,
  ): Observable<TrialBalanceRowDto[]> {
    let params = new HttpParams().set('branchPublicId', branchPublicId).set('asOf', asOf);
    const ccId = costCenterPublicId?.trim();
    if (ccId) {
      params = params.set('costCenterPublicId', ccId);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/trial-balance`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeTrialBalanceRow(row))),
    );
  }

  getAccountStatementSummary(
    branchPublicId: string,
    from: string,
    to: string,
    parentAccountPublicId?: string | null,
    includeZeroBalances = true,
  ): Observable<AccountStatementSummaryReportDto> {
    let params = new HttpParams()
      .set('branchPublicId', branchPublicId)
      .set('from', from)
      .set('to', to)
      .set('includeZeroBalances', String(includeZeroBalances));
    const parentId = parentAccountPublicId?.trim();
    if (parentId) {
      params = params.set('parentAccountPublicId', parentId);
    }
    return this.http
      .get<ApiResponse<unknown>>(`${this.base}/account-statement-summary`, { params })
      .pipe(
        map(unwrapApiResponse),
        map((raw) => normalizeAccountStatementSummaryReport(raw)),
      );
  }

  getAccountStatementDetail(
    branchPublicId: string,
    accountPublicId: string,
    from: string,
    to: string,
  ): Observable<AccountStatementDetailReportDto> {
    const params = new HttpParams()
      .set('branchPublicId', branchPublicId)
      .set('accountPublicId', accountPublicId.trim())
      .set('from', from)
      .set('to', to);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/account-statement`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeAccountStatementDetailReport(raw)),
    );
  }

  getGeneralLedger(
    branchPublicId: string,
    from: string,
    to: string,
    accountPublicId?: string | null,
    costCenterPublicId?: string | null,
  ): Observable<GeneralLedgerRowDto[]> {
    let params = new HttpParams()
      .set('branchPublicId', branchPublicId)
      .set('from', from)
      .set('to', to);
    const accountId = accountPublicId?.trim();
    if (accountId) {
      params = params.set('accountPublicId', accountId);
    }
    const ccId = costCenterPublicId?.trim();
    if (ccId) {
      params = params.set('costCenterPublicId', ccId);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/general-ledger`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => (Array.isArray(raw) ? raw : []).map((row) => normalizeGeneralLedgerRow(row))),
    );
  }

  getIncomeStatement(
    branchPublicId: string,
    from: string,
    to: string,
    costCenterPublicId?: string | null,
  ): Observable<IncomeStatementDto> {
    let params = new HttpParams()
      .set('branchPublicId', branchPublicId)
      .set('from', from)
      .set('to', to);
    const ccId = costCenterPublicId?.trim();
    if (ccId) {
      params = params.set('costCenterPublicId', ccId);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/income-statement`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeIncomeStatement(raw)),
    );
  }

  getBalanceSheet(
    branchPublicId: string,
    asOf: string,
    costCenterPublicId?: string | null,
  ): Observable<BalanceSheetDto> {
    let params = new HttpParams().set('branchPublicId', branchPublicId).set('asOf', asOf);
    const ccId = costCenterPublicId?.trim();
    if (ccId) {
      params = params.set('costCenterPublicId', ccId);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/balance-sheet`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeBalanceSheet(raw)),
    );
  }

  getSimpleCashFlow(branchPublicId: string, from: string, to: string): Observable<SimpleCashFlowDto> {
    const params = new HttpParams()
      .set('branchPublicId', branchPublicId)
      .set('from', from)
      .set('to', to);
    return this.http.get<ApiResponse<unknown>>(`${this.base}/simple-cash-flow`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeSimpleCashFlow(raw)),
    );
  }

  getBudgetSummary(
    branchPublicId: string,
    asOfDate?: string | null,
    costCenterPublicId?: string | null,
  ): Observable<BudgetSummaryReportDto> {
    let params = new HttpParams().set('branchPublicId', branchPublicId);
    const asOf = asOfDate?.trim();
    if (asOf) {
      params = params.set('asOfDate', asOf);
    }
    const ccId = costCenterPublicId?.trim();
    if (ccId) {
      params = params.set('costCenterPublicId', ccId);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/budget-summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeBudgetSummaryReport(raw)),
    );
  }

  getPartnerLedger(
    partnerPublicId: string,
    from: string,
    to: string,
    branchPublicId?: string | null,
  ): Observable<PartnerLedgerReportDto> {
    let params = new HttpParams()
      .set('partnerPublicId', partnerPublicId.trim())
      .set('from', from)
      .set('to', to);
    const branchId = branchPublicId?.trim();
    if (branchId) {
      params = params.set('branchPublicId', branchId);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/partner-ledger`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizePartnerLedgerReport(raw)),
    );
  }

  getQuarterlyFinancialSummary(
    branchPublicId: string,
    year: number,
    costCenterPublicId?: string | null,
  ): Observable<QuarterlyFinancialSummaryReportDto> {
    let params = new HttpParams().set('branchPublicId', branchPublicId).set('year', String(year));
    const ccId = costCenterPublicId?.trim();
    if (ccId) {
      params = params.set('costCenterPublicId', ccId);
    }
    return this.http.get<ApiResponse<unknown>>(`${this.base}/quarterly-financial-summary`, { params }).pipe(
      map(unwrapApiResponse),
      map((raw) => normalizeQuarterlyFinancialSummaryReport(raw)),
    );
  }
}
