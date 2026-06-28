/** PartnerType — `POST/PUT /api/partners` */
export const PartnerType = {
  Customer: 1,
  Supplier: 2,
  Both: 3,
} as const;

export type PartnerTypeValue = (typeof PartnerType)[keyof typeof PartnerType];

/** BalanceType — opening balance */
export const BalanceType = {
  Debit: 1,
  Credit: 2,
} as const;

export type BalanceTypeValue = (typeof BalanceType)[keyof typeof BalanceType];

/** `GET /api/partners` row */
export interface PartnerListItemDto {
  publicId: string;
  code: string;
  partnerType: PartnerTypeValue;
  nameAr: string;
  nameEn: string;
  countryPublicId: string | null;
  openingBalance: number;
  openingBalanceType: BalanceTypeValue;
  /** Read-only running balance when returned by the API. */
  currentBalance?: number | null;
  isActive: boolean;
}

/** `GET /api/partners/{publicId}` */
export interface PartnerDetailDto {
  publicId: string;
  code: string;
  partnerType: PartnerTypeValue;
  nameAr: string;
  nameEn: string;
  countryPublicId: string | null;
  ledgerAccountPublicId: string | null;
  ledgerAccountCode: string | null;
  ledgerCurrencyPublicId: string | null;
  creditLimit: number;
  openingBalance: number;
  openingBalanceType: BalanceTypeValue;
  openingBalanceDate: string | null;
  currentBalance?: number | null;
  isActive: boolean;
}

export interface PartnersListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  includeInactive?: boolean;
  partnerType?: PartnerTypeValue | null;
}

export interface PartnersParentsLookupQuery {
  includeInactive?: boolean;
  partnerType?: PartnerTypeValue | null;
  excludePartnerPublicId?: string | null;
}

export interface PartnerLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  partnerType: PartnerTypeValue;
  isActive: boolean;
}

export interface PartnerCreatePayload {
  partnerType: PartnerTypeValue;
  nameAr: string;
  nameEn: string;
  countryPublicId?: string | null;
  ledgerAccountPublicId?: string | null;
  ledgerCurrencyPublicId?: string | null;
  creditLimit?: number;
  openingBalance?: number;
  openingBalanceType?: BalanceTypeValue;
  openingBalanceDate?: string | null;
}

export interface PartnerUpdatePayload extends PartnerCreatePayload {
  code: string;
  isActive: boolean;
}

/** `GET /api/partners/{id}/contacts` */
export interface PartnerContactDetailDto {
  publicId: string;
  partnerPublicId: string;
  nameAr: string;
  nameEn: string;
  isPrimary: boolean;
}

export interface PartnerContactCreatePayload {
  nameAr: string;
  nameEn: string;
  isPrimary?: boolean;
}

export interface PartnerContactUpdatePayload {
  nameAr: string;
  nameEn: string;
  isPrimary: boolean;
}

/** `GET /api/partners/{id}/addresses` */
export interface PartnerAddressDetailDto {
  publicId: string;
  partnerPublicId: string;
  countryPublicId: string | null;
  isDefault: boolean;
}

export interface PartnerAddressCreatePayload {
  countryPublicId?: string | null;
  isDefault?: boolean;
}

export interface PartnerAddressUpdatePayload {
  countryPublicId?: string | null;
  isDefault: boolean;
}

/** `GET /api/partners/{id}/price-lists` */
export interface PartnerPriceListDetailDto {
  publicId: string;
  partnerPublicId: string;
  priceListPublicId: string;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
}

export interface PartnerPriceListCreatePayload {
  priceListPublicId: string;
  startDate?: string | null;
  endDate?: string | null;
  isActive?: boolean;
}

export interface PartnerPriceListUpdatePayload {
  priceListPublicId: string;
  startDate?: string | null;
  endDate?: string | null;
  isActive: boolean;
}

export interface PartnerSubResourceListQuery {
  pageNumber?: number;
  pageSize?: number;
}
