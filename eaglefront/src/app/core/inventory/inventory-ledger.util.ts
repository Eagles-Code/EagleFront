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
