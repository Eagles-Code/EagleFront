import { InventoryMovementType, type MovementBadgeTone } from './inventory-movement.model';

export function movementBadgeTone(type: InventoryMovementType): MovementBadgeTone {
  switch (type) {
    case InventoryMovementType.TransferIn:
    case InventoryMovementType.TransferOut:
    case InventoryMovementType.TransferInTransit:
    case InventoryMovementType.TransferInTransitClear:
      return 'transfer';
    case InventoryMovementType.OpeningBalance:
    case InventoryMovementType.InventoryCountAdjustment:
      return 'adjustment';
    case InventoryMovementType.Sale:
    case InventoryMovementType.PurchaseReturn:
    case InventoryMovementType.AdjustmentDecrease:
    case InventoryMovementType.Damage:
    case InventoryMovementType.Expiry:
    case InventoryMovementType.Consumption:
      return 'outgoing';
    case InventoryMovementType.Purchase:
    case InventoryMovementType.SalesReturn:
    case InventoryMovementType.AdjustmentIncrease:
    case InventoryMovementType.Production:
      return 'incoming';
    default:
      return 'adjustment';
  }
}

export function movementTypeI18nKey(type: InventoryMovementType): string {
  if (type >= InventoryMovementType.OpeningBalance && type <= InventoryMovementType.TransferInTransitClear) {
    return `inventoryMovementManagement.movementType.${type}`;
  }
  return 'inventoryMovementManagement.movementType.unknown';
}
