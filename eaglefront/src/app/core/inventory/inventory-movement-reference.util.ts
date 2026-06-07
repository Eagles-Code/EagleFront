import { InventoryMovementType } from './inventory-movement.model';

/** Subset of backend `ReferenceEntityType` used by inventory movements. */
export const InventoryReferenceEntityType = {
  SalesInvoice: 1,
  PurchaseInvoice: 2,
  SalesReturn: 3,
  PurchaseReturn: 4,
  InventoryTransfer: 6,
  InventoryCount: 9,
  InventoryOpeningBalance: 16,
} as const;

const OPENING_BALANCE_DOC_SENTINEL = 'OpeningBalance';

export interface InventoryMovementReferenceLink {
  route: string[] | null;
  documentNo: string | null;
}

export interface InventoryMovementReferenceRow {
  referenceEntityType: number;
  referenceEntityId: number;
  referenceDocumentNo?: string | null;
  referencePublicId?: string | null;
  movementType?: InventoryMovementType | number;
}

export interface InventoryMovementReferenceI18n {
  openingBalance: string;
  emptyReference: string;
  entityType: (type: number) => string;
}

export function buildInventoryMovementReferenceI18n(
  translate: (key: string) => string,
): InventoryMovementReferenceI18n {
  return {
    openingBalance: translate('inventoryMovementReference.openingBalance'),
    emptyReference: translate('inventoryMovementReference.empty'),
    entityType: (type) => translate(`inventoryMovementReference.entityType.${type}`),
  };
}

function isOpeningBalanceReference(row: InventoryMovementReferenceRow): boolean {
  return (
    row.referenceEntityType === InventoryReferenceEntityType.InventoryOpeningBalance ||
    row.movementType === InventoryMovementType.OpeningBalance
  );
}

function resolveDocumentNo(row: InventoryMovementReferenceRow): string | null {
  const raw = row.referenceDocumentNo?.trim();
  if (raw && raw !== OPENING_BALANCE_DOC_SENTINEL) {
    return raw;
  }
  const { documentNo } = inventoryMovementReferenceLink(
    row.referenceEntityType,
    row.referenceDocumentNo,
    row.referencePublicId,
  );
  if (documentNo && documentNo !== OPENING_BALANCE_DOC_SENTINEL) {
    return documentNo;
  }
  return null;
}

export function inventoryMovementReferenceLabel(
  row: InventoryMovementReferenceRow,
  i18n: InventoryMovementReferenceI18n,
): string {
  if (isOpeningBalanceReference(row)) {
    return i18n.openingBalance;
  }

  const documentNo = resolveDocumentNo(row);
  if (documentNo) {
    return documentNo;
  }

  if (row.referenceEntityType > 0) {
    const entityLabel = i18n.entityType(row.referenceEntityType).trim();
    if (entityLabel && !entityLabel.startsWith('inventoryMovementReference.')) {
      return entityLabel;
    }
  }

  return i18n.emptyReference;
}

export function inventoryMovementReferenceLink(
  referenceEntityType: number,
  referenceDocumentNo: string | null | undefined,
  referencePublicId: string | null | undefined,
): InventoryMovementReferenceLink {
  const docNo = referenceDocumentNo?.trim() || null;
  const publicId = referencePublicId?.trim() || null;

  if (!publicId && !docNo) {
    return { route: null, documentNo: null };
  }

  switch (referenceEntityType) {
    case InventoryReferenceEntityType.InventoryTransfer:
      return { route: ['/app/inventory/transfers', publicId!, 'edit'], documentNo: docNo };
    case InventoryReferenceEntityType.InventoryCount:
      return { route: ['/app/inventory/count-sessions', publicId!], documentNo: docNo };
    case InventoryReferenceEntityType.InventoryOpeningBalance:
      return { route: null, documentNo: docNo === OPENING_BALANCE_DOC_SENTINEL ? null : docNo };
    default:
      return { route: null, documentNo: docNo };
  }
}
