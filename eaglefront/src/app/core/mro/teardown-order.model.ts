export const TeardownOrderStatus = {
  Draft: 1,
  Confirmed: 2,
  PartiallyReinstalled: 3,
  Closed: 4,
  Cancelled: 5,
} as const;

export type TeardownOrderStatusValue = (typeof TeardownOrderStatus)[keyof typeof TeardownOrderStatus];

export const TeardownOrderReason = {
  MaintenanceRepair: 1,
  Refurbishment: 2,
  ComponentHarvesting: 3,
} as const;

export type TeardownOrderReasonValue = (typeof TeardownOrderReason)[keyof typeof TeardownOrderReason];

export const TeardownLineDestination = {
  ReturnToStock: 1,
  AllocatedToProduction: 2,
  AllocatedToMaintenance: 3,
} as const;

export type TeardownLineDestinationValue =
  (typeof TeardownLineDestination)[keyof typeof TeardownLineDestination];

export const TeardownLineStatus = {
  Removed: 1,
  Allocated: 2,
  PendingReturn: 3,
  Reinstalled: 4,
} as const;

export type TeardownLineStatusValue = (typeof TeardownLineStatus)[keyof typeof TeardownLineStatus];

export const TeardownReinstallSourceType = {
  SameSerialReturned: 1,
  StockSubstitute: 2,
  NewPurchase: 3,
} as const;

export type TeardownReinstallSourceTypeValue =
  (typeof TeardownReinstallSourceType)[keyof typeof TeardownReinstallSourceType];

export const TeardownPartCondition = {
  Sound: 1,
  SevereWear: 2,
  TotalDamage: 3,
  Usable: 4,
  NeedsMaintenance: 5,
} as const;

export type TeardownPartConditionValue =
  (typeof TeardownPartCondition)[keyof typeof TeardownPartCondition];

export interface TeardownOrdersListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string;
  sortBy?: string;
  descending?: boolean;
  branchPublicId?: string;
  warehousePublicId?: string;
  status?: TeardownOrderStatusValue;
  serialNo?: string;
  fromUtc?: string;
  toUtc?: string;
  linkedMaintenanceWorkOrderPublicId?: string;
}

export interface TeardownOrderListItemDto {
  publicId: string;
  documentNo: string;
  createdAt: string;
  status: TeardownOrderStatusValue;
  reason: TeardownOrderReasonValue;
  parentSerialNo: string;
  branchNameAr: string;
  branchNameEn: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  lineCount: number;
  linkedMaintenanceWorkOrderPublicId?: string | null;
}

export interface TeardownOrderLineDto {
  publicId: string;
  componentProductPublicId: string;
  productCode?: string;
  productNameAr?: string;
  productNameEn?: string;
  componentVariantPublicId?: string | null;
  removedSerialNumber?: string | null;
  removedBatchPublicId?: string | null;
  removalMovementPublicId?: string | null;
  qty?: number;
  conditionAtTeardown?: TeardownPartConditionValue | null;
  storageLocationCode?: string | null;
  actionTakenNotes?: string | null;
  destination?: TeardownLineDestinationValue | null;
  destinationReferencePublicId?: string | null;
  lineStatus: TeardownLineStatusValue;
  reinstallSourceType?: TeardownReinstallSourceTypeValue | null;
  reinstallMovementPublicId?: string | null;
  reinstallDate?: string | null;
}

export interface TeardownOrderDetailDto {
  publicId: string;
  documentNo: string;
  status: TeardownOrderStatusValue;
  reason: TeardownOrderReasonValue;
  branchPublicId: string;
  warehousePublicId: string;
  parentAssetSerialPublicId: string;
  parentSerialNo: string;
  sourceBomPublicId?: string | null;
  linkedMaintenanceWorkOrderPublicId?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  lines: TeardownOrderLineDto[];
}

export interface ConfirmTeardownOrderResult {
  publicId: string;
  status: TeardownOrderStatusValue;
  linesProcessed: number;
}

export interface SerialGenealogyTraceItemDto {
  occurredAt: string;
  eventType: string;
  titleAr: string;
  titleEn: string;
  documentNo?: string | null;
  referencePublicId?: string | null;
  referenceEntityType?: number | null;
  serialStatus?: number | null;
  lineStatus?: TeardownLineStatusValue | null;
  destination?: TeardownLineDestinationValue | null;
}

export interface CreateTeardownOrderDraftPayload {
  branchPublicId: string;
  warehousePublicId: string;
  parentAssetSerialPublicId: string;
  reason: TeardownOrderReasonValue;
  sourceBomPublicId?: string | null;
  linkedMaintenanceWorkOrderPublicId?: string | null;
}

export interface AddTeardownLinePayload {
  componentProductPublicId: string;
  componentVariantPublicId?: string | null;
  removedSerialNumber?: string | null;
  removedBatchPublicId?: string | null;
}

export interface AllocateTeardownLinePayload {
  destination: TeardownLineDestinationValue;
  destinationReferencePublicId: string;
}

export interface ReinstallTeardownLinePayload {
  reinstallSourceType: TeardownReinstallSourceTypeValue;
  reinstallSerialNumber?: string | null;
  reinstallBatchPublicId?: string | null;
  reinstallDate?: string | null;
}
