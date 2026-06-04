/** `GET /api/inventory/balances` list item. */
export interface InventoryBalanceListItemDto {
  publicId: string;
  warehousePublicId: string;
  warehouseCode: string;
  productPublicId: string;
  productCode: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  productVariantCode: string | null;
  onHandQty: number;
  reservedQty: number;
  averageCost: number;
  lastCost: number;
  lastMovementAt: string | null;
}

export interface InventoryBalancesListQuery {
  pageNumber: number;
  pageSize: number;
  warehousePublicId?: string | null;
  productPublicId?: string | null;
}

/** Row enriched with lookup labels for display. */
export interface InventoryBalanceDisplayRow extends InventoryBalanceListItemDto {
  warehouseLabel: string;
  productLabel: string;
  productLabelSecondary: string;
}
