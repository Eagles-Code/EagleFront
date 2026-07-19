import type { ProductionOrderComponentDto } from '../../../core/manufacturing/production-order.model';

export const PRODUCTION_RECEIPT_REASON_CODES = [
  'RC01',
  'RC02',
  'RC03',
  'RC04',
] as const;

export type ProductionReceiptReasonCode = (typeof PRODUCTION_RECEIPT_REASON_CODES)[number];

export type ProductionReceiptValidationErrorKey =
  | 'manufacturingProductionReceipt.errors.qtyRequired'
  | 'manufacturingProductionReceipt.errors.qtyExceedsRemaining'
  | 'manufacturingProductionReceipt.errors.reasonRequiredWhenScrap'
  | 'manufacturingProductionReceipt.errors.batchRequired'
  | 'manufacturingProductionReceipt.errors.serialRequired'
  | 'manufacturingProductionReceipt.errors.byProductWarehouseRequired'
  | 'manufacturingProductionReceipt.errors.nothingToReceive';

export function validateReceivedQty(
  qty: number,
  remainingQty: number,
): ProductionReceiptValidationErrorKey | null {
  if (!Number.isFinite(qty) || qty <= 0) {
    return 'manufacturingProductionReceipt.errors.qtyRequired';
  }
  if (qty > remainingQty) {
    return 'manufacturingProductionReceipt.errors.qtyExceedsRemaining';
  }
  return null;
}

export function validateScrapReason(
  scrapQty: number,
  reasonCode: string | null | undefined,
): ProductionReceiptValidationErrorKey | null {
  if (scrapQty > 0 && !reasonCode?.trim()) {
    return 'manufacturingProductionReceipt.errors.reasonRequiredWhenScrap';
  }
  return null;
}

export function validateBatchRequirement(
  requiresBatch: boolean,
  batchNo: string | null | undefined,
  batchPublicId: string | null | undefined,
): ProductionReceiptValidationErrorKey | null {
  if (!requiresBatch) {
    return null;
  }
  if (batchPublicId?.trim() || batchNo?.trim()) {
    return null;
  }
  return 'manufacturingProductionReceipt.errors.batchRequired';
}

export function validateByProductRow(
  receivedQty: number,
  destinationWarehousePublicId: string | null | undefined,
): ProductionReceiptValidationErrorKey | null {
  if (receivedQty <= 0) {
    return null;
  }
  if (!destinationWarehousePublicId?.trim()) {
    return 'manufacturingProductionReceipt.errors.byProductWarehouseRequired';
  }
  return null;
}

export function reasonCodeLabelKey(code: ProductionReceiptReasonCode): string {
  return `manufacturingProductionReceipt.reasonCodes.${code}`;
}

export function componentDisplayName(
  row: Pick<ProductionOrderComponentDto, 'productNameAr' | 'productNameEn' | 'productCode'>,
  lang: 'ar' | 'en',
): string {
  const name = lang === 'en' ? row.productNameEn : row.productNameAr;
  const displayName =
    name?.trim() || (lang === 'en' ? row.productNameAr : row.productNameEn)?.trim() || '—';
  return row.productCode?.trim() ? `${row.productCode} — ${displayName}` : displayName;
}

export function warehouseDisplayLabel(
  row: Pick<
    ProductionOrderComponentDto,
    'destinationWarehouseCode' | 'destinationWarehouseNameAr' | 'destinationWarehouseNameEn'
  >,
  lang: 'ar' | 'en',
): string {
  const name = lang === 'en' ? row.destinationWarehouseNameEn : row.destinationWarehouseNameAr;
  const displayName =
    name?.trim() ||
    (lang === 'en' ? row.destinationWarehouseNameAr : row.destinationWarehouseNameEn)?.trim() ||
    '—';
  return row.destinationWarehouseCode?.trim()
    ? `${displayName} (${row.destinationWarehouseCode})`
    : displayName;
}
