/** `InventoryMovementType` — see `08-INVENTORY.md` §3. */
export enum InventoryMovementType {
  OpeningBalance = 1,
  Purchase = 2,
  PurchaseReturn = 3,
  Sale = 4,
  SalesReturn = 5,
  TransferIn = 6,
  TransferOut = 7,
  AdjustmentIncrease = 8,
  AdjustmentDecrease = 9,
  InventoryCountAdjustment = 10,
  Damage = 11,
  Expiry = 12,
  Production = 13,
  Consumption = 14,
  TransferInTransit = 15,
  TransferInTransitClear = 16,
}

/** `GET /api/inventory/movements` list item. */
export interface InventoryMovementListItemDto {
  publicId: string;
  movementDate: string;
  movementType: InventoryMovementType;
  referenceEntityType: number;
  referenceEntityId: number;
  warehousePublicId: string;
  warehouseCode: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  productVariantCode: string | null;
  batchPublicId: string | null;
  batchNo: string | null;
  qty: number;
  baseQty: number;
  unitCost: number;
  referenceDocumentNo: string | null;
  referencePublicId: string | null;
}

export interface InventoryMovementsListQuery {
  pageNumber: number;
  pageSize: number;
  warehousePublicId?: string | null;
  productPublicId?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
  descending?: boolean;
}

/** Ledger row with running balance for item card screen. */
export interface InventoryLedgerRow extends InventoryMovementListItemDto {
  incomingQty: number;
  outgoingQty: number;
  runningBalance: number;
  referenceLabel: string;
  /** Section header row when viewing all warehouses. */
  isWarehouseSectionHeader?: boolean;
  warehouseSectionLabel?: string;
}

export interface InventoryLedgerTotals {
  opening: number;
  totalIncoming: number;
  totalOutgoing: number;
  closing: number;
}

/** Row enriched with lookup labels for display. */
export interface InventoryMovementDisplayRow extends InventoryMovementListItemDto {
  warehouseLabel: string;
  productLabel: string;
  productLabelSecondary: string;
  referenceLabel: string;
}

export type MovementBadgeTone = 'incoming' | 'outgoing' | 'adjustment' | 'transfer';
