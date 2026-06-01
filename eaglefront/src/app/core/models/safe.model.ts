/** `GET /api/treasury/safes` row */
export interface SafeListItemDto {
  publicId: string;
  code: string;
  branchPublicId: string;
  branchNameAr: string | null;
  branchNameEn: string | null;
  nameAr: string;
  nameEn: string;
  currencyPublicId: string;
  currencyCode: string | null;
  currencyNameAr: string | null;
  currencyNameEn: string | null;
  openingBalance: number;
  currentBalance: number;
  isMain: boolean;
  isActive: boolean;
}

/** `GET /api/treasury/safes/{publicId}` */
export interface SafeDetailDto extends SafeListItemDto {
  ledgerAccountPublicId: string | null;
}

export interface SafesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  branchPublicId?: string | null;
  includeInactive?: boolean;
}

export interface SafeCreatePayload {
  branchPublicId: string;
  nameAr: string;
  nameEn: string;
  currencyPublicId: string;
  openingBalance?: number;
  isMain?: boolean;
}

export interface SafeUpdatePayload {
  nameAr: string;
  nameEn: string;
  branchPublicId: string;
  currencyPublicId: string;
  isMain: boolean;
  isActive: boolean;
}
