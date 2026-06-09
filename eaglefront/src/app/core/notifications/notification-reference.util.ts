/** Subset of backend `ReferenceEntityType` used for notification deep links. */
export const NotificationReferenceEntityType = {
  InventoryTransfer: 6,
  StockRequest: 35,
  InventoryTransferDiscrepancy: 36,
} as const;

export function notificationReferenceRoute(
  referenceEntityType: number | null | undefined,
  referenceEntityPublicId: string | null | undefined,
): string[] | null {
  const publicId = referenceEntityPublicId?.trim();
  if (!publicId) {
    return null;
  }

  switch (referenceEntityType) {
    case NotificationReferenceEntityType.InventoryTransfer:
      return ['/app/inventory/transfers', publicId];
    case NotificationReferenceEntityType.StockRequest:
      return ['/app/inventory/stock-requests', publicId];
    case NotificationReferenceEntityType.InventoryTransferDiscrepancy:
      return ['/app/inventory/discrepancies', publicId];
    default:
      return null;
  }
}
