/** `AccountType` enum — matches Eagle API. */
export const ACCOUNT_TYPES = [1, 2, 3, 4, 5, 6] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** `AccountNature` enum — Debit=1, Credit=2. */
export const ACCOUNT_NATURES = [1, 2] as const;
export type AccountNature = (typeof ACCOUNT_NATURES)[number];

/** `GET /api/accounting/accounts/chart` row. */
export interface AccountChartRowDto {
  publicId: string;
  code: string;
  parentAccountPublicId: string | null;
  nameAr: string;
  nameEn: string;
  accountType: AccountType;
  nature: AccountNature;
  levelNo: number;
  isLeaf: boolean;
  allowPosting: boolean;
  isControlAccount: boolean;
  currencyPublicId: string | null;
  currencyCode: string | null;
  isSystem: boolean;
  isActive: boolean;
}

/** `GET /api/accounting/accounts/{publicId}`. */
export interface AccountDetailDto extends AccountChartRowDto {
  parentAccountCode: string | null;
}

/** `GET /api/accounting/accounts/lookup` row. */
export interface AccountLookupDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  allowPosting: boolean;
  isLeaf: boolean;
}

/** `GET /api/accounting/accounts/next-code`. */
export interface NextAccountCodeDto {
  suggestedCode: string;
  formatDescriptionEn: string;
  formatDescriptionAr: string;
}

export interface AccountCreatePayload {
  parentAccountPublicId: string | null;
  nameAr: string;
  nameEn: string;
  accountType: AccountType;
  nature: AccountNature;
  isLeaf: boolean;
  allowPosting: boolean;
  isControlAccount: boolean;
  currencyPublicId: string | null;
}

export interface AccountUpdatePayload {
  nameAr: string;
  nameEn: string;
  accountType: AccountType;
  nature: AccountNature;
  isLeaf: boolean;
  allowPosting: boolean;
  isControlAccount: boolean;
  clearCurrency: boolean;
  currencyPublicId: string | null;
  isActive: boolean;
}

/** `GET /api/accounting/reports/trial-balance` row. */
export interface TrialBalanceRowDto {
  accountPublicId: string;
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  totalDebit: number;
  totalCredit: number;
  netBalance: number;
}

/** `GET /api/accounting/accounts/fixed-asset-net-balances` row. */
export interface FixedAssetAccountNetBalanceDto {
  assetAccountPublicId: string;
  accumulatedDepreciationAccountPublicId: string;
  costBalance: number;
  accumulatedDepreciationBalance: number;
  netBookValue: number;
}

/** `GET /api/accounting/reports/general-ledger` row. */
export interface GeneralLedgerRowDto {
  entryDate: string;
  documentNo: string;
  journalEntryPublicId: string;
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  debit: number;
  credit: number;
}

/** `GET /api/accounting/reports/account-statement-summary` row. */
export interface AccountStatementSummaryRowDto {
  accountPublicId: string;
  parentAccountPublicId: string | null;
  code: string;
  nameAr: string;
  nameEn: string;
  linkedEntityNameAr: string | null;
  linkedEntityNameEn: string | null;
  depth: number;
  isGroup: boolean;
  openingBalance: number;
  periodDebit: number;
  periodCredit: number;
  closingBalance: number;
}

export interface AccountStatementSummaryTotalsDto {
  openingBalance: number;
  periodDebit: number;
  periodCredit: number;
  closingBalance: number;
}

/** `GET /api/accounting/reports/account-statement-summary`. */
export interface AccountStatementSummaryReportDto {
  parentAccountPublicId: string | null;
  parentAccountCode: string | null;
  parentAccountNameAr: string | null;
  parentAccountNameEn: string | null;
  fromDate: string;
  toDate: string;
  rows: AccountStatementSummaryRowDto[];
  totals: AccountStatementSummaryTotalsDto;
}

/** `GET /api/accounting/reports/account-statement` line. */
export interface AccountStatementLineDto {
  entryDate: string;
  documentNo: string;
  journalEntryPublicId: string;
  descriptionAr: string;
  descriptionEn: string;
  debit: number;
  credit: number;
  balance: number;
}

/** `GET /api/accounting/reports/account-statement`. */
export interface AccountStatementDetailReportDto {
  accountPublicId: string;
  accountCode: string;
  accountNameAr: string;
  accountNameEn: string;
  branchPublicId: string;
  fromDate: string;
  toDate: string;
  openingBalance: number;
  periodDebit: number;
  periodCredit: number;
  closingBalance: number;
  lines: AccountStatementLineDto[];
}
