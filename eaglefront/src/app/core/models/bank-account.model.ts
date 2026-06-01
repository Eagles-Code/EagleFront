/** `GET /api/treasury/bank-accounts` row */
export interface BankAccountListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  currencyPublicId: string;
  currencyCode: string | null;
  currencyNameAr: string | null;
  currencyNameEn: string | null;
  openingBalance: number;
  currentBalance: number;
  isActive: boolean;
  /** Optional when API provides them */
  iban: string | null;
  ledgerAccountCode: string | null;
}

/** `GET /api/treasury/bank-accounts/{publicId}` */
export interface BankAccountDetailDto extends BankAccountListItemDto {
  ledgerAccountPublicId: string | null;
}

export interface BankAccountsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  includeInactive?: boolean;
}

export interface BankAccountCreatePayload {
  nameAr: string;
  nameEn: string;
  currencyPublicId: string;
  openingBalance?: number;
}

export interface BankAccountUpdatePayload {
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

/** `GET /api/treasury/bank-accounts/next-code` — preview only; does not reserve. */
export interface NextBankAccountCodeDto {
  suggestedCode: string;
}
