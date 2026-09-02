import type {
  InventoryTransferFulfillmentStatusValue,
} from './inventory-transfer.model';

export interface InventoryTransferProductLineListItemDto {
  transferPublicId: string;
  transferCode: string;
  fromWarehousePublicId: string;
  fromWarehouseNameAr: string;
  fromWarehouseNameEn: string;
  toWarehousePublicId: string;
  toWarehouseNameAr: string;
  toWarehouseNameEn: string;
  transferDate: string;
  fulfillmentStatus: InventoryTransferFulfillmentStatusValue;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  expectedQty: number;
  receivedQty: number;
  remainingQty: number;
}

export interface InventoryTransferProductLinesListQuery {
  pageNumber: number;
  pageSize: number;
  warehousePublicId?: string | null;
  status?: InventoryTransferFulfillmentStatusValue | null;
  fromUtc?: string | null;
  toUtc?: string | null;
  search?: string | null;
  productPublicId?: string | null;
}

export interface PendingTransferReceiptLinesQuery {
  warehousePublicId?: string | null;
}
