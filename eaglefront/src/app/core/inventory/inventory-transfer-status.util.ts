import {
  InventoryTransferFulfillmentStatus,
  type InventoryTransferFulfillmentStatusValue,
} from './inventory-transfer.model';

/** Modifier class for fulfillment status badges (use with `itm-badge` / `itd-badge`). */
export function inventoryTransferFulfillmentStatusBadgeClass(
  status: InventoryTransferFulfillmentStatusValue,
): string {
  switch (status) {
    case InventoryTransferFulfillmentStatus.Draft:
      return 'inv-transfer-status--draft';
    case InventoryTransferFulfillmentStatus.InTransit:
      return 'inv-transfer-status--transit';
    case InventoryTransferFulfillmentStatus.PartiallyReceived:
      return 'inv-transfer-status--partial';
    case InventoryTransferFulfillmentStatus.Received:
      return 'inv-transfer-status--received';
    case InventoryTransferFulfillmentStatus.Cancelled:
      return 'inv-transfer-status--cancelled';
    default:
      return 'inv-transfer-status--unknown';
  }
}

/** Cancel is allowed only before or during receipt — not after full receive. */
export function canCancelInventoryTransfer(status: InventoryTransferFulfillmentStatusValue): boolean {
  return (
    status === InventoryTransferFulfillmentStatus.InTransit ||
    status === InventoryTransferFulfillmentStatus.PartiallyReceived
  );
}
