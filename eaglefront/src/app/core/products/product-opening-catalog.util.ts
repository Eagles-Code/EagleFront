import type { ProductListItemDto, ProductLookupItem } from '../models/product.model';

/** Product row for opening-balance picker (lookup + barcode from list). */
export interface OpeningBalanceProductOption {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  sku: string | null;
  barcode: string | null;
  isActive: boolean;
}

export function toOpeningBalanceProductOption(
  row: ProductListItemDto | ProductLookupItem,
  barcode: string | null = null,
): OpeningBalanceProductOption {
  const listRow = row as ProductListItemDto;
  const bc =
    barcode ??
    (typeof listRow.barcode === 'string' && listRow.barcode.trim() ? listRow.barcode.trim() : null);
  return {
    publicId: row.publicId,
    code: row.code,
    nameAr: row.nameAr,
    nameEn: row.nameEn,
    sku: row.sku ?? null,
    barcode: bc,
    isActive: row.isActive,
  };
}

export function mergeLookupWithListBarcodes(
  lookup: readonly ProductLookupItem[],
  listItems: readonly ProductListItemDto[],
): OpeningBalanceProductOption[] {
  const barcodeById = new Map<string, string | null>();
  for (const item of listItems) {
    const bc = item.barcode?.trim() || null;
    barcodeById.set(item.publicId, bc);
  }
  return lookup.map((p) => toOpeningBalanceProductOption(p, barcodeById.get(p.publicId) ?? null));
}

export function filterOpeningBalanceProducts(
  products: readonly OpeningBalanceProductOption[],
  query: string,
  max = 20,
): OpeningBalanceProductOption[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return products.filter((p) => p.isActive).slice(0, max);
  }
  return products
    .filter((p) => {
      if (!p.isActive) {
        return false;
      }
      const hay = `${p.code} ${p.nameAr} ${p.nameEn} ${p.sku ?? ''} ${p.barcode ?? ''}`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, max);
}

/** Exact match on barcode, SKU, or product code (for scanner / Enter). */
export function findExactOpeningBalanceProduct(
  products: readonly OpeningBalanceProductOption[],
  query: string,
): OpeningBalanceProductOption | null {
  const q = query.trim().toLowerCase();
  if (!q) {
    return null;
  }
  const matches = products.filter((p) => {
    if (!p.isActive) {
      return false;
    }
    const barcode = p.barcode?.trim().toLowerCase();
    const sku = p.sku?.trim().toLowerCase();
    const code = p.code?.trim().toLowerCase();
    return barcode === q || sku === q || code === q;
  });
  if (matches.length === 1) {
    return matches[0]!;
  }
  if (matches.length > 1) {
    return matches[0]!;
  }
  return null;
}
