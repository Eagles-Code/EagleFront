import {
  InventoryMovementType,
  type InventoryLedgerRow,
  type InventoryLedgerTotals,
  type InventoryMovementListItemDto,
} from './inventory-movement.model';

export interface BuildInventoryLedgerOptions {
  fromUtc?: string | null;
  toUtc?: string | null;
  closingBalance?: number | null;
}

function movementTime(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function sortMovementsAsc(items: InventoryMovementListItemDto[]): InventoryMovementListItemDto[] {
  return [...items].sort((a, b) => {
    const da = movementTime(a.movementDate);
    const db = movementTime(b.movementDate);
    if (da !== db) {
      return da - db;
    }
    return a.publicId.localeCompare(b.publicId);
  });
}

function isBefore(iso: string, boundaryUtc: string): boolean {
  return movementTime(iso) < movementTime(boundaryUtc);
}

function isAfter(iso: string, boundaryUtc: string): boolean {
  return movementTime(iso) > movementTime(boundaryUtc);
}

function inRange(iso: string, fromUtc: string | null | undefined, toUtc: string | null | undefined): boolean {
  if (fromUtc?.trim() && isBefore(iso, fromUtc.trim())) {
    return false;
  }
  if (toUtc?.trim() && isAfter(iso, toUtc.trim())) {
    return false;
  }
  return true;
}

/** Sum of posted opening-balance movements (movement type 1). */
export function sumPostedOpeningBalanceQty(movements: InventoryMovementListItemDto[]): number {
  return movements
    .filter((row) => row.movementType === InventoryMovementType.OpeningBalance)
    .reduce((sum, row) => sum + row.baseQty, 0);
}

export function buildInventoryLedger(
  movements: InventoryMovementListItemDto[],
  options: BuildInventoryLedgerOptions = {},
): { rows: InventoryLedgerRow[]; totals: InventoryLedgerTotals; postedOpeningBalanceQty: number } {
  const sorted = sortMovementsAsc(movements);
  const fromUtc = options.fromUtc?.trim() || null;
  const toUtc = options.toUtc?.trim() || null;
  const postedOpeningBalanceQty = sumPostedOpeningBalanceQty(sorted);

  let opening = 0;
  if (fromUtc) {
    for (const row of sorted) {
      if (isBefore(row.movementDate, fromUtc)) {
        opening += row.baseQty;
      }
    }
  }

  const visible = sorted.filter((row) => inRange(row.movementDate, fromUtc, toUtc));
  let running = opening;
  let totalIncoming = 0;
  let totalOutgoing = 0;

  const rows: InventoryLedgerRow[] = visible.map((row) => {
    const delta = row.baseQty;
    running += delta;
    if (delta > 0) {
      totalIncoming += delta;
    } else if (delta < 0) {
      totalOutgoing += Math.abs(delta);
    }
    return {
      ...row,
      incomingQty: delta > 0 ? delta : 0,
      outgoingQty: delta < 0 ? Math.abs(delta) : 0,
      runningBalance: running,
      referenceLabel: '',
    };
  });

  const netChange = visible.reduce((sum, row) => sum + row.baseQty, 0);
  const closing =
    options.closingBalance !== null && options.closingBalance !== undefined
      ? options.closingBalance
      : rows.length
        ? rows[rows.length - 1]!.runningBalance
        : opening;

  if (!fromUtc) {
    opening = closing - netChange;
  }

  return {
    rows,
    postedOpeningBalanceQty,
    totals: {
      opening,
      totalIncoming,
      totalOutgoing,
      closing,
    },
  };
}

export interface BuildMultiWarehouseInventoryLedgerOptions extends BuildInventoryLedgerOptions {
  closingBalanceByWarehousePublicId?: ReadonlyMap<string, number | null | undefined>;
}

function warehouseKey(warehousePublicId: string): string {
  return warehousePublicId.trim().toLowerCase();
}

/** Builds per-warehouse ledgers with independent running balances, merged for display. */
export function buildMultiWarehouseInventoryLedger(
  movements: InventoryMovementListItemDto[],
  options: BuildMultiWarehouseInventoryLedgerOptions = {},
): { rows: InventoryLedgerRow[]; totals: InventoryLedgerTotals; postedOpeningBalanceQty: number } {
  const grouped = new Map<string, InventoryMovementListItemDto[]>();
  for (const row of movements) {
    const key = warehouseKey(row.warehousePublicId);
    const bucket = grouped.get(key) ?? [];
    bucket.push(row);
    grouped.set(key, bucket);
  }

  const warehouseKeys = [...grouped.keys()].sort((a, b) => {
    const codeA = grouped.get(a)?.[0]?.warehouseCode ?? a;
    const codeB = grouped.get(b)?.[0]?.warehouseCode ?? b;
    return codeA.localeCompare(codeB);
  });

  const mergedRows: InventoryLedgerRow[] = [];
  let postedOpeningBalanceQty = 0;
  const aggregateTotals: InventoryLedgerTotals = {
    opening: 0,
    totalIncoming: 0,
    totalOutgoing: 0,
    closing: 0,
  };

  for (const key of warehouseKeys) {
    const whMovements = grouped.get(key) ?? [];
    if (whMovements.length === 0) {
      continue;
    }
    const whPublicId = whMovements[0]!.warehousePublicId;
    const whCode = whMovements[0]!.warehouseCode || whPublicId;
    const closingBalance = options.closingBalanceByWarehousePublicId?.get(warehouseKey(whPublicId)) ?? null;
    const ledger = buildInventoryLedger(whMovements, {
      fromUtc: options.fromUtc,
      toUtc: options.toUtc,
      closingBalance,
    });
    postedOpeningBalanceQty += ledger.postedOpeningBalanceQty;
    aggregateTotals.opening += ledger.totals.opening;
    aggregateTotals.totalIncoming += ledger.totals.totalIncoming;
    aggregateTotals.totalOutgoing += ledger.totals.totalOutgoing;
    aggregateTotals.closing += ledger.totals.closing;

    mergedRows.push({
      ...whMovements[0]!,
      incomingQty: 0,
      outgoingQty: 0,
      runningBalance: ledger.totals.opening,
      referenceLabel: '',
      isWarehouseSectionHeader: true,
      warehouseSectionLabel: whCode,
    });

    mergedRows.push(...ledger.rows);
  }

  return {
    rows: mergedRows,
    postedOpeningBalanceQty,
    totals: aggregateTotals,
  };
}
