/** `GET /api/inventory/batches` list item / detail (08-INVENTORY §2). */
export interface InventoryBatchListItemDto {
  publicId: string;
  warehousePublicId: string;
  warehouseCode: string;
  productPublicId: string;
  productCode: string;
  productVariantPublicId: string | null;
  productVariantCode: string | null;
  batchNo: string;
  productionDate: string | null;
  expiryDate: string | null;
  qtyOnHand: number;
  unitCost: number;
  isActive: boolean;
}

export interface InventoryBatchesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  warehousePublicId?: string | null;
  productPublicId?: string | null;
  includeInactive?: boolean;
  expiryFromUtc?: string | null;
  expiryToUtc?: string | null;
}

export interface InventoryBatchCreatePayload {
  warehousePublicId: string;
  productPublicId: string;
  productVariantPublicId?: string | null;
  batchNo: string;
  productionDate?: string | null;
  expiryDate?: string | null;
  unitCost: number;
}

export interface InventoryBatchUpdatePayload {
  batchNo: string;
  productionDate?: string | null;
  expiryDate?: string | null;
  unitCost: number;
  isActive: boolean;
}
