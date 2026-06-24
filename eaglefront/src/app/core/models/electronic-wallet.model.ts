/** `GET /api/treasury/electronic-wallets` row */
export interface ElectronicWalletListItemDto {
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
  ledgerAccountCode: string | null;
}

/** `GET /api/treasury/electronic-wallets/{publicId}` */
export interface ElectronicWalletDetailDto extends ElectronicWalletListItemDto {
  ledgerAccountPublicId: string | null;
}

export interface ElectronicWalletsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  includeInactive?: boolean;
}

export interface ElectronicWalletCreatePayload {
  nameAr: string;
  nameEn: string;
  currencyPublicId: string;
  openingBalance?: number;
}

export interface ElectronicWalletUpdatePayload {
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

/** `GET /api/treasury/electronic-wallets/next-code` */
export interface NextElectronicWalletCodeDto {
  suggestedCode: string;
}
