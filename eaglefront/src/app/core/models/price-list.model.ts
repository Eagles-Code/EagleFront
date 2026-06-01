/** `PriceType` enum — see docs/03-CATALOG.md §9 */
export enum PriceType {
  Retail = 1,
  Wholesale = 2,
  Distributor = 3,
  Offer = 4,
  SpecialCustomer = 5,
  BranchSpecific = 6,
}

export const PRICE_TYPE_VALUES: PriceType[] = [
  PriceType.Retail,
  PriceType.Wholesale,
  PriceType.Distributor,
  PriceType.Offer,
  PriceType.SpecialCustomer,
  PriceType.BranchSpecific,
];

/** `GET /api/price-lists` row */
export interface PriceListListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  priceType: PriceType;
  branchPublicId: string | null;
  isDefault: boolean;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
}

/** `GET /api/price-lists/{publicId}` */
export interface PriceListDetailDto extends PriceListListItemDto {}

/** `GET /api/price-lists/lookup` */
export interface PriceListLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  priceType: PriceType;
  branchPublicId: string | null;
  isDefault: boolean;
}

export interface PriceListsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
  priceType?: PriceType | null;
  branchPublicId?: string | null;
}

export interface PriceListsLookupQuery {
  includeInactive?: boolean;
}

export interface PriceListCreatePayload {
  nameAr: string;
  nameEn: string;
  priceType: PriceType;
  branchPublicId: string | null;
  isDefault: boolean;
  startDate: string | null;
  endDate: string | null;
}

export interface PriceListUpdatePayload extends PriceListCreatePayload {
  isActive: boolean;
}
