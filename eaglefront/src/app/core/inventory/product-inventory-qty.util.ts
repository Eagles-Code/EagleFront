import type { InventoryBalanceListItemDto } from './inventory-balance.model';
import type { ProductWarehouseLinkDto } from '../models/product.model';

/** Sum on-hand qty per warehouse (includes all variants/batches/serials). */
export function aggregateOnHandQtyByWarehouse(
  balances: readonly InventoryBalanceListItemDto[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of balances) {
    const wh = row.warehousePublicId.trim();
    if (!wh) {
      continue;
    }
    map.set(wh, (map.get(wh) ?? 0) + row.onHandQty);
  }
  return map;
}

export function totalOnHandQty(balances: readonly InventoryBalanceListItemDto[]): number {
  return balances.reduce((sum, row) => sum + row.onHandQty, 0);
}

export function totalInventoryValue(balances: readonly InventoryBalanceListItemDto[]): number {
  return balances.reduce((sum, row) => sum + row.onHandQty * row.averageCost, 0);
}

/** Prefer live balances; fall back to API `availableQty` when balances are unavailable. */
export function enrichProductWarehouseLinks(
  links: readonly ProductWarehouseLinkDto[],
  onHandByWarehouse: ReadonlyMap<string, number>,
  useBalances: boolean,
): ProductWarehouseLinkDto[] {
  return links.map((link) => {
    const wh = link.warehousePublicId.trim();
    if (useBalances && wh) {
      const fromBalances = onHandByWarehouse.get(wh);
      return {
        ...link,
        availableQty: fromBalances ?? 0,
      };
    }
    return link;
  });
}

export function formatInventoryQty(qty: number, lang: 'ar' | 'en'): string {
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  return qty.toLocaleString(locale, { maximumFractionDigits: 4 });
}
