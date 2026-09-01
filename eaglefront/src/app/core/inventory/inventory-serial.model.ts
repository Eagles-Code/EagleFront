import type { InventoryMovementType } from './inventory-movement.model';

/** `InventorySerialStatus` — ledger row in `InventorySerials` (posted via movements). */
/** Matches `Eagle.Domain.Enums.InventorySerialStatus`. */
export const InventorySerialStatus = {
  InStock: 1,
  Sold: 2,
  ReturnedForService: 3,
  Scrapped: 4,
} as const;

export type InventorySerialStatusValue =
  (typeof InventorySerialStatus)[keyof typeof InventorySerialStatus];

/** `GET /api/inventory/serials` list item (08-INVENTORY §7). */
export interface InventorySerialListItemDto {
  publicId: string;
  serialNo: string;
  warehousePublicId: string;
  warehouseCode: string;
  warehouseNameAr: string | null;
  warehouseNameEn: string | null;
  productPublicId: string;
  productCode: string;
  productNameAr: string | null;
  productNameEn: string | null;
  productVariantPublicId: string | null;
  productVariantCode: string | null;
  status: InventorySerialStatusValue;
  lastMovementAt: string | null;
  /** From joined last movement — drives display label when status alone is misleading (e.g. transfer posted as Sold). */
  lastMovementType: InventoryMovementType | null;
}

export interface InventorySerialsListQuery {
  pageNumber: number;
  pageSize: number;
  warehousePublicId?: string | null;
  productPublicId?: string | null;
  serialNo?: string | null;
  status?: InventorySerialStatusValue | null;
}

export interface InventorySerialDisplayRow extends InventorySerialListItemDto {
  warehouseLabel: string;
  productLabel: string;
  productLabelSecondary: string | null;
  statusLabelKey: string;
  displayStatusLabelKey: string;
}

/** `GET /api/inventory/serials/timeline` event row. */
export interface SerialInventoryTimelineItemDto {
  occurredAt: string;
  eventType: string;
  titleAr: string;
  titleEn: string;
  documentNo?: string | null;
  referencePublicId?: string | null;
  serialStatus?: number | null;
  movementType?: number | null;
  referenceEntityType?: number | null;
  warehouseNameAr?: string | null;
  warehouseNameEn?: string | null;
}
