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
