/** `GET /api/currencies/{publicId}` — docs/02-CORE-SETUP §4. */
export interface CurrencyDetailDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  symbol: string | null;
  decimalPlaces: number;
  isBaseCurrency: boolean;
  isActive: boolean;
}

export interface CurrencyUpdatePayload {
  code: string;
  nameAr: string;
  nameEn: string;
  symbol: string | null;
  decimalPlaces: number;
  isBaseCurrency: boolean;
  isActive: boolean;
}
