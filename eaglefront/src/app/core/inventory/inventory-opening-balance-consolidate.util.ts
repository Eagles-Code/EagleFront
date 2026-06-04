import type { InventoryOpeningBalanceDraftLine } from './inventory-opening-balance.model';

export function openingBalanceDraftGroupKey(line: InventoryOpeningBalanceDraftLine): string {
  const batchKey = line.batchPublicId?.trim()
    ?? (line.pendingBatchCreate
      ? `new:${line.pendingBatchCreate.batchNo.trim()}`
      : '');
  return [
    line.warehousePublicId.trim(),
    line.productPublicId.trim(),
    line.productVariantPublicId?.trim() ?? '',
    batchKey,
    line.movementDate,
    String(line.unitCost),
  ].join('|');
}

/** Merge draft lines that share warehouse/product/variant/batch/cost/date (e.g. multiple serials → one API call). */
export function consolidateOpeningBalanceDraftLines(
  lines: readonly InventoryOpeningBalanceDraftLine[],
): InventoryOpeningBalanceDraftLine[] {
  const map = new Map<string, InventoryOpeningBalanceDraftLine>();
  for (const line of lines) {
    const key = openingBalanceDraftGroupKey(line);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        ...line,
        serialNumbers: line.serialNumbers?.length ? [...line.serialNumbers] : line.serialNumbers,
      });
      continue;
    }
    const mergedSerials = [
      ...(existing.serialNumbers ?? []),
      ...(line.serialNumbers ?? []),
    ].map((s) => s.trim()).filter(Boolean);
    if (mergedSerials.length > 0) {
      existing.serialNumbers = mergedSerials;
      existing.quantityBase = mergedSerials.length;
    } else {
      existing.quantityBase += line.quantityBase;
    }
    if (!existing.pendingBatchCreate && line.pendingBatchCreate) {
      existing.pendingBatchCreate = line.pendingBatchCreate;
    }
    if (!existing.batchPublicId && line.batchPublicId) {
      existing.batchPublicId = line.batchPublicId;
      existing.batchNo = line.batchNo;
    }
  }
  return [...map.values()];
}

/** True when the draft has multiple save groups (user should consolidate before save). */
export function openingBalanceDraftNeedsConsolidation(lines: readonly InventoryOpeningBalanceDraftLine[]): boolean {
  return consolidateOpeningBalanceDraftLines(lines).length < lines.length;
}
