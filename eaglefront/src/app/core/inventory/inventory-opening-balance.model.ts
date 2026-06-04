import type { InventoryBatchCreatePayload } from './inventory-batch.model';

/** `POST /api/inventory/opening-balances` request body. */
export interface InventoryOpeningBalanceCreatePayload {
  warehousePublicId: string;
  productPublicId: string;
  productVariantPublicId?: string | null;
  quantityBase: number;
  unitCost: number;
  movementDate: string;
  /** Required when product `hasSerial` is true. Count must match `quantityBase`. */
  serialNumbers?: string[] | null;
  /** For batch-tracked products when using an existing batch. */
  batchPublicId?: string | null;
}

/** Client-side draft line (notes are local only). */
export interface InventoryOpeningBalanceDraftLine {
  id: string;
  warehousePublicId: string;
  warehouseLabel: string;
  productPublicId: string;
  productCode: string;
  productLabel: string;
  productVariantPublicId: string | null;
  variantLabel: string | null;
  quantityBase: number;
  unitCost: number;
  unitLabel: string;
  currencyCode: string | null;
  movementDate: string;
  notes: string;
  serialNumbers?: string[] | null;
  batchPublicId?: string | null;
  batchNo?: string | null;
  /** Created on save when user enters a new batch number. */
  pendingBatchCreate?: InventoryBatchCreatePayload | null;
}
