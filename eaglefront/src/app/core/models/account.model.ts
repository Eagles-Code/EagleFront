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
