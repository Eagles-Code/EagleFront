/** Partner row with ledger link — for journal line dimension matching. */
export interface PartnerLedgerRowDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  ledgerAccountPublicId: string | null;
}

/** `GET /api/treasury/safes/lookup` row (with ledger when API provides it). */
export interface SafeLedgerLookupDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  ledgerAccountPublicId: string | null;
  isMain?: boolean;
}

/** `GET /api/treasury/bank-accounts/lookup` row (with ledger when API provides it). */
export interface BankAccountLedgerLookupDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  ledgerAccountPublicId: string | null;
}

/** `GET /api/treasury/electronic-wallets/lookup` row. */
export interface ElectronicWalletLedgerLookupDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  ledgerAccountPublicId: string | null;
}

export interface DimensionOption {
  publicId: string;
  label: string;
}
