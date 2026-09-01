import type { InventorySerialListItemDto } from './inventory-serial.model';
import type { InventorySerialStatusValue } from './inventory-serial.model';

export interface SerialLookupResult {
  found: boolean;
  exactMatches: InventorySerialListItemDto[];
  exactMatch: InventorySerialListItemDto | null;
}

export interface SerialLookupOptions {
  productPublicId?: string | null;
  warehousePublicId?: string | null;
  status?: InventorySerialStatusValue | null;
}
