export const InventoryWriteOffType = {
  Damage: 11,
  Expiry: 12,
} as const;

export type InventoryWriteOffTypeValue =
  (typeof InventoryWriteOffType)[keyof typeof InventoryWriteOffType];

export interface InventoryWriteOffListItemDto {
  publicId: string;
  code: string;
  warehousePublicId: string;
  warehouseCode: string;
  productPublicId: string;
  productCode: string;
  writeOffType: number;
  qty: number;
  unitCost: number;
  status: number;
  writeOffDate: string;
  reason: string | null;
}

export interface InventoryWriteOffCreatePayload {
  warehousePublicId: string;
  productPublicId: string;
  productVariantPublicId?: string | null;
  batchPublicId?: string | null;
  writeOffType: InventoryWriteOffTypeValue;
  quantity: number;
  unitPublicId: string;
  writeOffDate: string;
  reason?: string | null;
  notesAr?: string | null;
  notesEn?: string | null;
  serialNumbers?: string[] | null;
}

export interface InventoryWriteOffsListQuery {
  branchPublicId?: string | null;
  warehousePublicId?: string | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}
