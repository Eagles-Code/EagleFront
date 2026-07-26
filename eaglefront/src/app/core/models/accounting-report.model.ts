import type { AccountType } from './account.model';

export interface IncomeStatementLineDto {
  accountPublicId: string;
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  accountType: AccountType;
  netAmount: number;
}

export interface IncomeStatementDto {
  lines: IncomeStatementLineDto[];
  totalRevenue: number;
  totalExpense: number;
  totalCogs: number;
  netIncome: number;
}

export interface BalanceSheetLineDto {
  accountType: AccountType;
  accountPublicId: string;
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  balance: number;
}

export interface BalanceSheetDto {
  asOfDate: string;
  lines: BalanceSheetLineDto[];
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
}

export interface SimpleCashFlowLineDto {
  labelAr: string;
  labelEn: string;
  amount: number;
  category: string | null;
}

export interface SimpleCashFlowDto {
  fromDate: string;
  toDate: string;
  lines: SimpleCashFlowLineDto[];
  netCashChange: number;
  openingCash: number | null;
  closingCash: number | null;
}

export interface BudgetSummaryItemDto {
  costCenterPublicId: string | null;
  costCenterCode: string | null;
  costCenterNameAr: string | null;
  costCenterNameEn: string | null;
  budget: number | null;
  committed: number;
  actual: number;
  available: number | null;
  utilizationPercent: number | null;
  isOverBudget: boolean;
  fiscalYearPublicId: string | null;
  periodStart: string | null;
  periodEnd: string | null;
}

export interface BudgetSummaryReportDto {
  branchPublicId: string;
  asOfDate: string;
  items: BudgetSummaryItemDto[];
}

export interface PartnerLedgerReportLineDto {
  publicId: string;
  transactionDate: string;
  branchPublicId: string;
  branchCode: string;
  documentNo: string;
  referenceEntityType: number;
  journalEntryPublicId: string | null;
  debit: number;
  credit: number;
  balance: number;
}

export interface PartnerLedgerReportDto {
  partnerPublicId: string;
  partnerCode: string;
  partnerNameAr: string;
  partnerNameEn: string;
  branchPublicId: string | null;
  fromDate: string;
  toDate: string;
  openingBalance: number;
  closingBalance: number;
  totalDebit: number;
  totalCredit: number;
  lines: PartnerLedgerReportLineDto[];
}

export interface QuarterlyFinancialSummaryQuarterDto {
  label: string;
  fromDate: string;
  toDate: string;
  totalRevenue: number;
  totalExpense: number;
  totalCogs: number;
  netIncome: number;
  operatingInflows: number;
  operatingOutflows: number;
  operatingNet: number;
}

export interface QuarterlyFinancialSummaryReportDto {
  year: number;
  branchPublicId: string;
  quarters: QuarterlyFinancialSummaryQuarterDto[];
}
