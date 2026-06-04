import type { InventoryTransferLineDto } from './inventory-transfer.model';

export interface TransferLineSerialCacheEntry {
  productPublicId: string;
  unitPublicId: string;
  expectedQty: number;
  batchPublicId: string | null;
  serialNo: string;
}

const CACHE_PREFIX = 'eagle.itf.serial-cache.v1:';

function cacheKey(transferPublicId: string): string {
  return `${CACHE_PREFIX}${transferPublicId}`;
}

export function writeTransferLineSerialCache(
  transferPublicId: string,
  lines: readonly InventoryTransferLineDto[],
): void {
  if (!transferPublicId?.trim() || typeof sessionStorage === 'undefined') {
    return;
  }
  const entries: TransferLineSerialCacheEntry[] = [];
  for (const line of lines) {
    const serial = line.serialNo?.trim();
    if (!serial) {
      continue;
    }
    entries.push({
      productPublicId: line.productPublicId,
      unitPublicId: line.unitPublicId,
      expectedQty: line.expectedQty,
      batchPublicId: line.batchPublicId ?? null,
      serialNo: serial,
    });
  }
  if (entries.length === 0) {
    sessionStorage.removeItem(cacheKey(transferPublicId));
    return;
  }
  sessionStorage.setItem(cacheKey(transferPublicId), JSON.stringify(entries));
}

function lineFingerprint(entry: TransferLineSerialCacheEntry): string {
  return [
    entry.productPublicId,
    entry.unitPublicId,
    String(entry.expectedQty),
    entry.batchPublicId ?? '',
    entry.serialNo.trim().toLowerCase(),
  ].join('|');
}

function lineDtoFingerprint(line: InventoryTransferLineDto): string {
  return [
    line.productPublicId,
    line.unitPublicId,
    String(line.expectedQty),
    line.batchPublicId ?? '',
    line.serialNo?.trim().toLowerCase() ?? '',
  ].join('|');
}

/** Restore serialNo on lines when API/DB response omits it (e.g. after save + route reload). */
export function mergeTransferLinesWithSerialCache(
  transferPublicId: string,
  lines: InventoryTransferLineDto[],
): InventoryTransferLineDto[] {
  if (!transferPublicId?.trim() || typeof sessionStorage === 'undefined' || lines.length === 0) {
    return lines;
  }
  const raw = sessionStorage.getItem(cacheKey(transferPublicId));
  if (!raw) {
    return lines;
  }

  let entries: TransferLineSerialCacheEntry[];
  try {
    entries = JSON.parse(raw) as TransferLineSerialCacheEntry[];
  } catch {
    return lines;
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    return lines;
  }

  const pool = [...entries];

  return lines.map((line) => {
    if (line.serialNo?.trim()) {
      const idx = pool.findIndex((e) => lineFingerprint(e) === lineDtoFingerprint(line));
      if (idx >= 0) {
        pool.splice(idx, 1);
      }
      return line;
    }

    const idx = pool.findIndex(
      (e) =>
        e.productPublicId === line.productPublicId &&
        e.unitPublicId === line.unitPublicId &&
        e.expectedQty === line.expectedQty &&
        (e.batchPublicId ?? null) === (line.batchPublicId ?? null),
    );
    if (idx < 0) {
      return line;
    }

    const [hit] = pool.splice(idx, 1);
    return { ...line, serialNo: hit.serialNo };
  });
}

export function clearTransferLineSerialCache(transferPublicId: string): void {
  if (!transferPublicId?.trim() || typeof sessionStorage === 'undefined') {
    return;
  }
  sessionStorage.removeItem(cacheKey(transferPublicId));
}
