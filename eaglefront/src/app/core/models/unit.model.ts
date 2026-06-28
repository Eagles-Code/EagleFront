/** `GET /api/units` row */
export interface UnitListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

/** `GET /api/units/{publicId}` */
export interface UnitDetailDto extends UnitListItemDto {}

/** `GET /api/units/lookup` */
export interface UnitLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

export interface UnitsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
}

export interface UnitsLookupQuery {
  includeInactive?: boolean;
}

export interface UnitCreatePayload {
  nameAr: string;
  nameEn: string;
}

export interface UnitUpdatePayload {
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}
