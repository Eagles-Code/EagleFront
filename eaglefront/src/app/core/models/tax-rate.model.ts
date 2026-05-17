/** `TaxApplicationType` — docs/02-CORE-SETUP §8. */
export const TaxApplicationType = {
  Inclusive: 1,
  Exclusive: 2,
} as const;

export type TaxApplicationTypeValue = (typeof TaxApplicationType)[keyof typeof TaxApplicationType];

/** `GET /api/tax-rates` row — docs/02-CORE-SETUP.md §8 Tax Rates. */
export interface TaxRateListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  rate: number;
  applicationType: TaxApplicationTypeValue;
  isDefault: boolean;
  isActive: boolean;
}

/** `GET /api/tax-rates/{publicId}`. */
export interface TaxRateDetailDto extends TaxRateListItemDto {}

/** `GET /api/tax-rates/lookup` row. */
export interface TaxRateLookupDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  rate: number;
  applicationType: TaxApplicationTypeValue;
}

export interface TaxRatesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
}

export interface TaxRateCreatePayload {
  nameAr: string;
  nameEn: string;
  rate: number;
  applicationType?: TaxApplicationTypeValue;
  isDefault?: boolean;
}

export interface TaxRateUpdatePayload {
  code: string;
  nameAr: string;
  nameEn: string;
  rate: number;
  applicationType: TaxApplicationTypeValue;
  isDefault: boolean;
  isActive: boolean;
}
