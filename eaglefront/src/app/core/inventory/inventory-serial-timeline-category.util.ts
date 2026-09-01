import { InventoryReferenceEntityType } from './inventory-movement-reference.util';
import { InventoryMovementType } from './inventory-movement.model';
import { InventorySerialStatus, type SerialInventoryTimelineItemDto } from './inventory-serial.model';

export type SerialTimelineEventCategory =
  | 'openingBalance'
  | 'transfer'
  | 'purchase'
  | 'sale'
  | 'maintenance'
  | 'other';

export function serialTimelineEventCategory(item: SerialInventoryTimelineItemDto): SerialTimelineEventCategory {
  const eventKey = normalizeKey(item.eventType);

  if (isMaintenanceEvent(eventKey, item)) {
    return 'maintenance';
  }
  if (isOpeningBalanceEvent(eventKey, item)) {
    return 'openingBalance';
  }
  if (isTransferEvent(eventKey, item)) {
    return 'transfer';
  }
  if (isPurchaseEvent(eventKey, item)) {
    return 'purchase';
  }
  if (isSaleEvent(eventKey, item)) {
    return 'sale';
  }
  return 'other';
}

export function serialTimelineEventCategoryI18nKey(item: SerialInventoryTimelineItemDto): string {
  const category = serialTimelineEventCategory(item);
  return `inventorySerialTrace.eventCategory.${category}`;
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]/g, '');
}

function isMaintenanceEvent(eventKey: string, item: SerialInventoryTimelineItemDto): boolean {
  if (eventKey.includes('maintenance')) {
    return true;
  }
  if (item.serialStatus === InventorySerialStatus.ReturnedForService && item.movementType == null) {
    return true;
  }
  const title = `${item.titleAr} ${item.titleEn}`.toLowerCase();
  return title.includes('صيان') || title.includes('maint');
}

function isOpeningBalanceEvent(eventKey: string, item: SerialInventoryTimelineItemDto): boolean {
  return (
    eventKey.includes('openingbalance') ||
    item.movementType === InventoryMovementType.OpeningBalance ||
    item.referenceEntityType === InventoryReferenceEntityType.InventoryOpeningBalance
  );
}

function isTransferEvent(eventKey: string, item: SerialInventoryTimelineItemDto): boolean {
  return (
    eventKey.includes('transferout') ||
    eventKey.includes('transferin') ||
    eventKey.includes('transfer') ||
    item.movementType === InventoryMovementType.TransferIn ||
    item.movementType === InventoryMovementType.TransferOut ||
    item.movementType === InventoryMovementType.TransferInTransit ||
    item.movementType === InventoryMovementType.TransferInTransitClear ||
    item.referenceEntityType === InventoryReferenceEntityType.InventoryTransfer
  );
}

function isPurchaseEvent(eventKey: string, item: SerialInventoryTimelineItemDto): boolean {
  if (eventKey.includes('purchasereturn')) {
    return false;
  }
  return (
    eventKey.includes('purchase') ||
    eventKey.includes('goodsreceipt') ||
    item.movementType === InventoryMovementType.Purchase ||
    item.referenceEntityType === InventoryReferenceEntityType.PurchaseInvoice
  );
}

function isSaleEvent(eventKey: string, item: SerialInventoryTimelineItemDto): boolean {
  if (eventKey.includes('salesreturn')) {
    return false;
  }
  return (
    eventKey.includes('sale') ||
    item.movementType === InventoryMovementType.Sale ||
    item.movementType === InventoryMovementType.Consumption ||
    item.referenceEntityType === InventoryReferenceEntityType.SalesInvoice
  );
}
