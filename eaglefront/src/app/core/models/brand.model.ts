/** `GET /api/brands` row */
export interface BrandListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  logoUrl: string | null;
  isActive: boolean;
}

/** `GET /api/brands/{publicId}` */
export interface BrandDetailDto extends BrandListItemDto {}

/** `GET /api/brands/lookup` */
export interface BrandLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  logoUrl: string | null;
  isActive: boolean;
}

export interface BrandsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
}

export interface BrandsLookupQuery {
  includeInactive?: boolean;
}

export interface BrandCreatePayload {
  nameAr: string;
  nameEn: string;
  logoImage?: File | null;
}

export interface BrandUpdatePayload {
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
  logoImage?: File | null;
}
