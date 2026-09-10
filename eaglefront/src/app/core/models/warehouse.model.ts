/** `WarehouseCostingMethod` — docs/02-CORE-SETUP §7 */
export const WarehouseCostingMethod = {
  WeightedAverage: 1,
  Fifo: 2,
} as const;

export type WarehouseCostingMethodValue =
  (typeof WarehouseCostingMethod)[keyof typeof WarehouseCostingMethod];

/** Matches backend `WarehouseUsageType`. */
export const WarehouseUsageType = {
  General: 1,
  Maintenance: 2,
  Parts: 3,
} as const;

export type WarehouseUsageTypeValue = (typeof WarehouseUsageType)[keyof typeof WarehouseUsageType];

/** `GET /api/warehouses` row */
export interface WarehouseListItemDto {
  publicId: string;
  code: string;
  branchPublicId: string;
  branchCode: string;
  nameAr: string;
  nameEn: string;
  isDefault: boolean;
  costingMethod: WarehouseCostingMethodValue;
  usageType: WarehouseUsageTypeValue;
  isActive: boolean;
}

/** `GET /api/warehouses/{publicId}` */
export interface WarehouseDetailDto extends WarehouseListItemDto {}

/** `GET /api/warehouses/lookup` */
export interface WarehouseLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  branchPublicId: string;
  usageType: WarehouseUsageTypeValue;
}

export interface WarehousesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
}

export interface WarehousesLookupQuery {
  branchPublicId?: string | null;
  includeInactive?: boolean;
  usageType?: WarehouseUsageTypeValue | null;
  excludeFromCount?: boolean;
}

export interface WarehouseCreatePayload {
  branchPublicId: string;
  nameAr: string;
  nameEn: string;
  isDefault?: boolean;
  costingMethod?: WarehouseCostingMethodValue;
  usageType?: WarehouseUsageTypeValue;
  linkAllProducts?: boolean;
}

/** `POST /api/warehouses` */
export interface WarehouseCreateResult {
  publicId: string;
  linksCreated: number;
  totalProducts: number;
}

export interface WarehouseUpdatePayload {
  code: string;
  branchPublicId: string;
  nameAr: string;
  nameEn: string;
  isDefault: boolean;
  costingMethod: WarehouseCostingMethodValue;
  usageType?: WarehouseUsageTypeValue;
  isActive: boolean;
}

/** `POST /api/warehouses/{publicId}/products/link-all` */
export interface WarehouseLinkAllProductsResult {
  linksCreated: number;
  totalProducts: number;
}
