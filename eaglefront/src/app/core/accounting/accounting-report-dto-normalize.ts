import type { AccountType } from '../models/account.model';
import type {
  BalanceSheetDto,
  BalanceSheetLineDto,
  IncomeStatementDto,
  IncomeStatementLineDto,
  SimpleCashFlowDto,
  SimpleCashFlowLineDto,
  BudgetSummaryReportDto,
  BudgetSummaryItemDto,
  PartnerLedgerReportDto,
  PartnerLedgerReportLineDto,
  QuarterlyFinancialSummaryReportDto,
  QuarterlyFinancialSummaryQuarterDto,
} from '../models/accounting-report.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function strNull(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const s = String(v).trim();
  return s ? normalizeGuidString(s) || s : null;
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return defaultValue;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

function accountType(o: Record<string, unknown>): AccountType {
  const n = Math.trunc(num(o, 'accountType', 'AccountType', 1));
  if (n >= 1 && n <= 6) {
    return n as AccountType;
  }
  return 1;
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

function normalizeIncomeStatementLine(raw: unknown): IncomeStatementLineDto {
  const o = asRecord(raw);
  return {
    accountPublicId:
      normalizeGuidString(str(o, 'accountPublicId', 'AccountPublicId')) ||
      str(o, 'accountPublicId', 'AccountPublicId'),
    accountCode: str(o, 'accountCode', 'AccountCode'),
    accountNameAr: str(o, 'accountNameAr', 'AccountNameAr'),
    accountNameEn: str(o, 'accountNameEn', 'AccountNameEn'),
    accountType: accountType(o),
    netAmount: num(o, 'netAmount', 'NetAmount'),
  };
}

export function normalizeIncomeStatement(raw: unknown): IncomeStatementDto {
  const o = asRecord(raw);
  const linesRaw = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(linesRaw) ? linesRaw.map(normalizeIncomeStatementLine) : [];
  return {
    lines,
    totalRevenue: num(o, 'totalRevenue', 'TotalRevenue'),
    totalExpense: num(o, 'totalExpense', 'TotalExpense'),
    totalCogs: num(o, 'totalCogs', 'TotalCogs'),
    netIncome: num(o, 'netIncome', 'NetIncome'),
  };
}

function normalizeBalanceSheetLine(raw: unknown): BalanceSheetLineDto {
  const o = asRecord(raw);
  return {
    accountType: accountType(o),
    accountPublicId:
      normalizeGuidString(str(o, 'accountPublicId', 'AccountPublicId')) ||
      str(o, 'accountPublicId', 'AccountPublicId'),
    accountCode: str(o, 'accountCode', 'AccountCode'),
    accountNameAr: str(o, 'accountNameAr', 'AccountNameAr'),
    accountNameEn: str(o, 'accountNameEn', 'AccountNameEn'),
    balance: num(o, 'balance', 'Balance'),
  };
}

export function normalizeBalanceSheet(raw: unknown): BalanceSheetDto {
  const o = asRecord(raw);
  const linesRaw = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(linesRaw) ? linesRaw.map(normalizeBalanceSheetLine) : [];
  const asOfRaw = o['asOfDate'] ?? o['AsOfDate'];
  return {
    asOfDate: asOfRaw ? String(asOfRaw).slice(0, 10) : '',
    lines,
    totalAssets: num(o, 'totalAssets', 'TotalAssets'),
    totalLiabilities: num(o, 'totalLiabilities', 'TotalLiabilities'),
    totalEquity: num(o, 'totalEquity', 'TotalEquity'),
  };
}

function normalizeCashFlowLine(raw: unknown): SimpleCashFlowLineDto {
  const o = asRecord(raw);
  return {
    labelAr: str(o, 'labelAr', 'LabelAr') || str(o, 'nameAr', 'NameAr'),
    labelEn: str(o, 'labelEn', 'LabelEn') || str(o, 'nameEn', 'NameEn'),
    amount: num(o, 'amount', 'Amount') || num(o, 'netAmount', 'NetAmount'),
    category: strNull(o, 'category', 'Category'),
  };
}

export function normalizeSimpleCashFlow(raw: unknown): SimpleCashFlowDto {
  const o = asRecord(raw);
  const linesRaw = o['lines'] ?? o['Lines'] ?? o['items'] ?? o['Items'];
  const lines = Array.isArray(linesRaw) ? linesRaw.map(normalizeCashFlowLine) : [];
  const fromRaw = o['fromDate'] ?? o['FromDate'] ?? o['from'] ?? o['From'];
  const toRaw = o['toDate'] ?? o['ToDate'] ?? o['to'] ?? o['To'];
  return {
    fromDate: fromRaw ? String(fromRaw).slice(0, 10) : '',
    toDate: toRaw ? String(toRaw).slice(0, 10) : '',
    lines,
    netCashChange: num(o, 'netCashChange', 'NetCashChange') || num(o, 'netChange', 'NetChange'),
    openingCash: (() => {
      const v = o['openingCash'] ?? o['OpeningCash'];
      return v === null || v === undefined ? null : num(o, 'openingCash', 'OpeningCash');
    })(),
    closingCash: (() => {
      const v = o['closingCash'] ?? o['ClosingCash'];
      return v === null || v === undefined ? null : num(o, 'closingCash', 'ClosingCash');
    })(),
  };
}

function numNull(o: Record<string, unknown>, camel: string, pascal: string): number | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function dateStr(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return null;
  }
  return String(v).slice(0, 10);
}

function normalizeBudgetSummaryItem(raw: unknown): BudgetSummaryItemDto {
  const o = asRecord(raw);
  return {
    costCenterPublicId: strNull(o, 'costCenterPublicId', 'CostCenterPublicId'),
    costCenterCode: strNull(o, 'costCenterCode', 'CostCenterCode'),
    costCenterNameAr: strNull(o, 'costCenterNameAr', 'CostCenterNameAr'),
    costCenterNameEn: strNull(o, 'costCenterNameEn', 'CostCenterNameEn'),
    budget: numNull(o, 'budget', 'Budget'),
    committed: num(o, 'committed', 'Committed'),
    actual: num(o, 'actual', 'Actual'),
    available: numNull(o, 'available', 'Available'),
    utilizationPercent: numNull(o, 'utilizationPercent', 'UtilizationPercent'),
    isOverBudget: Boolean(o['isOverBudget'] ?? o['IsOverBudget']),
    fiscalYearPublicId: strNull(o, 'fiscalYearPublicId', 'FiscalYearPublicId'),
    periodStart: dateStr(o, 'periodStart', 'PeriodStart'),
    periodEnd: dateStr(o, 'periodEnd', 'PeriodEnd'),
  };
}

export function normalizeBudgetSummaryReport(raw: unknown): BudgetSummaryReportDto {
  const o = asRecord(raw);
  const itemsRaw = o['items'] ?? o['Items'];
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeBudgetSummaryItem) : [];
  const asOfRaw = o['asOfDate'] ?? o['AsOfDate'];
  return {
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    asOfDate: asOfRaw ? String(asOfRaw).slice(0, 10) : '',
    items,
  };
}

function normalizePartnerLedgerLine(raw: unknown): PartnerLedgerReportLineDto {
  const o = asRecord(raw);
  const txRaw = o['transactionDate'] ?? o['TransactionDate'];
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    transactionDate: txRaw ? String(txRaw) : '',
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    branchCode: str(o, 'branchCode', 'BranchCode'),
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    referenceEntityType: Math.trunc(num(o, 'referenceEntityType', 'ReferenceEntityType')),
    journalEntryPublicId: strNull(o, 'journalEntryPublicId', 'JournalEntryPublicId'),
    debit: num(o, 'debit', 'Debit'),
    credit: num(o, 'credit', 'Credit'),
    balance: num(o, 'balance', 'Balance'),
  };
}

export function normalizePartnerLedgerReport(raw: unknown): PartnerLedgerReportDto {
  const o = asRecord(raw);
  const linesRaw = o['lines'] ?? o['Lines'];
  const lines = Array.isArray(linesRaw) ? linesRaw.map(normalizePartnerLedgerLine) : [];
  const fromRaw = o['fromDate'] ?? o['FromDate'];
  const toRaw = o['toDate'] ?? o['ToDate'];
  return {
    partnerPublicId:
      normalizeGuidString(str(o, 'partnerPublicId', 'PartnerPublicId')) ||
      str(o, 'partnerPublicId', 'PartnerPublicId'),
    partnerCode: str(o, 'partnerCode', 'PartnerCode'),
    partnerNameAr: str(o, 'partnerNameAr', 'PartnerNameAr'),
    partnerNameEn: str(o, 'partnerNameEn', 'PartnerNameEn'),
    branchPublicId: strNull(o, 'branchPublicId', 'BranchPublicId'),
    fromDate: fromRaw ? String(fromRaw).slice(0, 10) : '',
    toDate: toRaw ? String(toRaw).slice(0, 10) : '',
    openingBalance: num(o, 'openingBalance', 'OpeningBalance'),
    closingBalance: num(o, 'closingBalance', 'ClosingBalance'),
    totalDebit: num(o, 'totalDebit', 'TotalDebit'),
    totalCredit: num(o, 'totalCredit', 'TotalCredit'),
    lines,
  };
}

function normalizeQuarterlyFinancialQuarter(raw: unknown): QuarterlyFinancialSummaryQuarterDto {
  const o = asRecord(raw);
  const fromRaw = o['fromDate'] ?? o['FromDate'];
  const toRaw = o['toDate'] ?? o['ToDate'];
  return {
    label: str(o, 'label', 'Label'),
    fromDate: fromRaw ? String(fromRaw).slice(0, 10) : '',
    toDate: toRaw ? String(toRaw).slice(0, 10) : '',
    totalRevenue: num(o, 'totalRevenue', 'TotalRevenue'),
    totalExpense: num(o, 'totalExpense', 'TotalExpense'),
    totalCogs: num(o, 'totalCogs', 'TotalCogs'),
    netIncome: num(o, 'netIncome', 'NetIncome'),
    operatingInflows: num(o, 'operatingInflows', 'OperatingInflows'),
    operatingOutflows: num(o, 'operatingOutflows', 'OperatingOutflows'),
    operatingNet: num(o, 'operatingNet', 'OperatingNet'),
  };
}

export function normalizeQuarterlyFinancialSummaryReport(
  raw: unknown,
): QuarterlyFinancialSummaryReportDto {
  const o = asRecord(raw);
  const quartersRaw = o['quarters'] ?? o['Quarters'];
  const quarters = Array.isArray(quartersRaw) ? quartersRaw.map(normalizeQuarterlyFinancialQuarter) : [];
  return {
    year: Math.trunc(num(o, 'year', 'Year', new Date().getFullYear())),
    branchPublicId:
      normalizeGuidString(str(o, 'branchPublicId', 'BranchPublicId')) ||
      str(o, 'branchPublicId', 'BranchPublicId'),
    quarters,
  };
}
