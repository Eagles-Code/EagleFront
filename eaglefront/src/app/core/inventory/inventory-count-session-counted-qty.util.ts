import { isLocalInventoryCountLineId } from './inventory-count-session-local-draft';
import type {
  InventoryCountSessionDetailDto,
  InventoryCountSessionLineDto,
} from './inventory-count-session.model';

export interface CountedQtyLineUpdate {
  linePublicId: string;
  countedQty: number | null;
}

export interface PendingLineAddPayload {
  productPublicId: string;
  countedQty: number | null;
}

/** True when merged actual qty differs from last loaded server snapshot. */
export function hasUnsavedCountedQtyChanges(
  detail: InventoryCountSessionDetailDto,
  mergedLines: InventoryCountSessionLineDto[],
  hasPendingLines: boolean,
): boolean {
  if (hasPendingLines) {
    return true;
  }
  const serverById = new Map(detail.lines.map((l) => [l.publicId, l]));
  return mergedLines.some((m) => {
    if (isLocalInventoryCountLineId(m.publicId)) {
      return false;
    }
    const server = serverById.get(m.publicId);
    return (m.countedQty ?? null) !== (server?.countedQty ?? null);
  });
}

/** Server lines whose counted qty should be PUT to the API. */
export function collectServerCountedQtyUpdates(
  detail: InventoryCountSessionDetailDto,
  mergedLines: InventoryCountSessionLineDto[],
): CountedQtyLineUpdate[] {
  const serverById = new Map(detail.lines.map((l) => [l.publicId, l]));
  const serverByProduct = new Map(detail.lines.map((l) => [l.productPublicId, l]));
  const updates: CountedQtyLineUpdate[] = [];
  const seenLineIds = new Set<string>();

  for (const merged of mergedLines) {
    if (isLocalInventoryCountLineId(merged.publicId)) {
      const server = serverByProduct.get(merged.productPublicId);
      if (!server || server.countedQty === merged.countedQty) {
        continue;
      }
      if (!seenLineIds.has(server.publicId)) {
        seenLineIds.add(server.publicId);
        updates.push({ linePublicId: server.publicId, countedQty: merged.countedQty ?? null });
      }
      continue;
    }

    const server = serverById.get(merged.publicId);
    if (!server || server.countedQty === merged.countedQty) {
      continue;
    }
    if (!seenLineIds.has(merged.publicId)) {
      seenLineIds.add(merged.publicId);
      updates.push({ linePublicId: merged.publicId, countedQty: merged.countedQty ?? null });
    }
  }
  return updates;
}

export function countLinesWithCountedQty(lines: InventoryCountSessionLineDto[]): number {
  return lines.filter((l) => l.countedQty != null).length;
}

/** Ensures every merged line with an actual qty exists on the server with the same value. */
export function mergedCountedQtysPersisted(
  mergedLines: InventoryCountSessionLineDto[],
  savedLines: InventoryCountSessionLineDto[],
): boolean {
  const savedById = new Map(savedLines.map((l) => [l.publicId, l]));
  const savedByProduct = new Map(savedLines.map((l) => [l.productPublicId, l]));

  for (const merged of mergedLines) {
    if (merged.countedQty == null) {
      continue;
    }
    const saved = isLocalInventoryCountLineId(merged.publicId)
      ? savedByProduct.get(merged.productPublicId)
      : savedById.get(merged.publicId);
    if (!saved || saved.countedQty !== merged.countedQty) {
      return false;
    }
  }
  return true;
}
