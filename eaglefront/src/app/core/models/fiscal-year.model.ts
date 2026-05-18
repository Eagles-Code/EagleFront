/** `GET /api/accounting/fiscal-years` row. */
export interface FiscalYearListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  isClosed: boolean;
}

/** `GET /api/accounting/fiscal-years/{publicId}` and `/current`. */
export interface FiscalYearDetailDto extends FiscalYearListItemDto {
  isCurrent?: boolean;
  remainingPeriodsUntilYearClose?: number;
}

/** `GET /api/accounting/fiscal-years/{id}/periods` row. */
export interface AccountingPeriodListItemDto {
  publicId: string;
  periodNo: number;
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
  isClosed: boolean;
  closedAt: string | null;
  journalEntryCount: number;
}

export interface FiscalYearsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
}

export interface FiscalYearCreatePayload {
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
}

export interface FiscalYearUpdatePayload {
  nameAr: string;
  nameEn: string;
  startDate: string;
  endDate: string;
}

/** `GET .../financial-summary`. */
export interface FiscalYearFinancialSummaryDto {
  openingBalance: number;
  currentBalance: number;
  balanceChangePercent: number | null;
  asOfDate: string;
}

/** `GET .../operation-stats`. */
export interface FiscalYearOperationStatsDto {
  salesInvoiceCount: number;
  purchaseInvoiceCount: number;
  receiptVoucherCount: number;
  paymentVoucherCount: number;
  partnerSettlementCount: number;
}

export interface TrialBalanceRowDto {
  accountPublicId: string;
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  totalDebit: number;
  totalCredit: number;
  netBalance: number;
}

export interface TrialBalanceDto {
  fiscalYearPublicId: string;
  fiscalYearCode: string;
  asOfDate: string;
  rows: TrialBalanceRowDto[];
}

export interface TrialBalancePrintDto extends TrialBalanceDto {
  fiscalYearNameAr: string;
  fiscalYearNameEn: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  layout: string;
}

export const PeriodChangeAction = {
  Closed: 1,
  Reopened: 2,
} as const;

export type PeriodChangeActionValue = (typeof PeriodChangeAction)[keyof typeof PeriodChangeAction];

export interface PeriodChangeLogItemDto {
  publicId: string;
  periodPublicId: string;
  periodNo: number;
  periodNameAr: string;
  periodNameEn: string;
  action: PeriodChangeActionValue;
  occurredAt: string;
  userDisplayName: string;
}

export interface PeriodChangeLogQuery {
  pageNumber: number;
  pageSize: number;
}

export interface PeriodPrintDto {
  fiscalYearPublicId: string;
  fiscalYearCode: string;
  fiscalYearNameAr: string;
  fiscalYearNameEn: string;
  periodPublicId: string;
  periodNo: number;
  periodNameAr: string;
  periodNameEn: string;
  startDate: string;
  endDate: string;
  isClosed: boolean;
  closedAt: string | null;
  journalEntryCount: number;
  layout: string;
}
