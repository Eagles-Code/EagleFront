import type { InventoryCountSessionLineDto } from './inventory-count-session.model';

export const INVENTORY_COUNT_LOCAL_LINE_PREFIX = 'local:';

const PENDING_KEY_PREFIX = 'eagle.countSession.pending.';
const EDITS_KEY_PREFIX = 'eagle.countSession.edits.';

export interface InventoryCountSessionPendingLine {
  localId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  unitPublicId: string;
  unitNameAr: string;
  unitNameEn: string;
  systemQty: number;
  countedQty: number | null;
}

export interface InventoryCountSessionLineEditSnapshot {
  countedQty: number | null;
}

export function isLocalInventoryCountLineId(publicId: string): boolean {
  return publicId.startsWith(INVENTORY_COUNT_LOCAL_LINE_PREFIX);
}

export function toLocalInventoryCountLineId(localId: string): string {
  return `${INVENTORY_COUNT_LOCAL_LINE_PREFIX}${localId}`;
}

export function pendingLineToSessionLine(p: InventoryCountSessionPendingLine): InventoryCountSessionLineDto {
  const countedQty = p.countedQty;
  const differenceQty = countedQty == null ? 0 : countedQty - p.systemQty;
  return {
    publicId: toLocalInventoryCountLineId(p.localId),
    productPublicId: p.productPublicId,
    productCode: p.productCode,
    productNameAr: p.productNameAr,
    productNameEn: p.productNameEn,
    productVariantPublicId: null,
    productVariantCode: null,
    unitPublicId: p.unitPublicId,
    unitNameAr: p.unitNameAr,
    unitNameEn: p.unitNameEn,
    batchPublicId: null,
    batchNo: null,
    systemQty: p.systemQty,
    countedQty,
    differenceQty,
  };
}

export function loadPendingLines(sessionPublicId: string): InventoryCountSessionPendingLine[] {
  try {
    const raw = localStorage.getItem(`${PENDING_KEY_PREFIX}${sessionPublicId}`);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isValidPendingLine);
  } catch {
    return [];
  }
}

export function savePendingLines(sessionPublicId: string, lines: InventoryCountSessionPendingLine[]): void {
  try {
    if (lines.length === 0) {
      localStorage.removeItem(`${PENDING_KEY_PREFIX}${sessionPublicId}`);
      return;
    }
    localStorage.setItem(`${PENDING_KEY_PREFIX}${sessionPublicId}`, JSON.stringify(lines));
  } catch {
    /* ignore */
  }
}

export function loadLineEdits(
  sessionPublicId: string,
): Record<string, InventoryCountSessionLineEditSnapshot> {
  try {
    const raw = localStorage.getItem(`${EDITS_KEY_PREFIX}${sessionPublicId}`);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return {};
    }
    const out: Record<string, InventoryCountSessionLineEditSnapshot> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof key !== 'string' || !value || typeof value !== 'object') {
        continue;
      }
      const countedQty = (value as { countedQty?: unknown }).countedQty;
      out[key] = {
        countedQty:
          countedQty === null || countedQty === undefined
            ? null
            : typeof countedQty === 'number' && Number.isFinite(countedQty)
              ? countedQty
              : null,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function saveLineEdits(
  sessionPublicId: string,
  edits: Record<string, { countedQty: number | null; dirty: boolean }>,
): void {
  const dirty = Object.entries(edits).filter(([, v]) => v.dirty);
  try {
    if (dirty.length === 0) {
      localStorage.removeItem(`${EDITS_KEY_PREFIX}${sessionPublicId}`);
      return;
    }
    const snapshot: Record<string, InventoryCountSessionLineEditSnapshot> = {};
    for (const [id, v] of dirty) {
      snapshot[id] = { countedQty: v.countedQty };
    }
    localStorage.setItem(`${EDITS_KEY_PREFIX}${sessionPublicId}`, JSON.stringify(snapshot));
  } catch {
    /* ignore */
  }
}

export function clearLocalDraft(sessionPublicId: string): void {
  try {
    localStorage.removeItem(`${PENDING_KEY_PREFIX}${sessionPublicId}`);
    localStorage.removeItem(`${EDITS_KEY_PREFIX}${sessionPublicId}`);
  } catch {
    /* ignore */
  }
}

function isValidPendingLine(value: unknown): value is InventoryCountSessionPendingLine {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const o = value as Record<string, unknown>;
  return (
    typeof o['localId'] === 'string' &&
    typeof o['productPublicId'] === 'string' &&
    typeof o['productCode'] === 'string' &&
    typeof o['productNameAr'] === 'string' &&
    typeof o['productNameEn'] === 'string'
  );
}
