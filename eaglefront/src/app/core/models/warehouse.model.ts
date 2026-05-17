/** `WarehouseCostingMethod` — docs/02-CORE-SETUP §7 */
export const WarehouseCostingMethod = {
  WeightedAverage: 1,
  Fifo: 2,
} as const;

export type WarehouseCostingMethodValue =
  (typeof WarehouseCostingMethod)[keyof typeof WarehouseCostingMethod];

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
}

export interface WarehouseCreatePayload {
  branchPublicId: string;
  nameAr: string;
  nameEn: string;
  isDefault?: boolean;
  costingMethod?: WarehouseCostingMethodValue;
}

export interface WarehouseUpdatePayload {
  code: string;
  branchPublicId: string;
  nameAr: string;
  nameEn: string;
  isDefault: boolean;
  costingMethod: WarehouseCostingMethodValue;
  isActive: boolean;
}
