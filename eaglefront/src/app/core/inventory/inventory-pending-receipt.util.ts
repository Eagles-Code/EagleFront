import type { InventoryTransferProductLineListItemDto } from './inventory-transfer-product-line.model';

export interface PendingTransferReceiptRow {
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  pendingQty: number;
}

function aggregateKey(line: InventoryTransferProductLineListItemDto): string {
  return `${line.productPublicId}|${line.unitPublicId}`;
}

export function aggregatePendingTransferReceiptLines(
  lines: InventoryTransferProductLineListItemDto[],
): PendingTransferReceiptRow[] {
  const map = new Map<string, PendingTransferReceiptRow>();

  for (const line of lines) {
    if (line.remainingQty <= 0) {
      continue;
    }
    const key = aggregateKey(line);
    const existing = map.get(key);
    if (existing) {
      existing.pendingQty += line.remainingQty;
      continue;
    }
    map.set(key, {
      productPublicId: line.productPublicId,
      productCode: line.productCode,
      productNameAr: line.productNameAr,
      productNameEn: line.productNameEn,
      unitPublicId: line.unitPublicId,
      unitNameAr: line.unitNameAr,
      unitNameEn: line.unitNameEn,
      pendingQty: line.remainingQty,
    });
  }

  return [...map.values()].sort((a, b) => {
    const codeCmp = a.productCode.localeCompare(b.productCode, undefined, { sensitivity: 'base' });
    if (codeCmp !== 0) {
      return codeCmp;
    }
    return a.unitNameAr.localeCompare(b.unitNameAr, undefined, { sensitivity: 'base' });
  });
}
