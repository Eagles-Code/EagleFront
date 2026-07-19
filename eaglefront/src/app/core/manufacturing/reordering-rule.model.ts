/** `ReorderingTriggerMode` — `GET/POST/PUT /api/manufacturing/reordering-rules` */
export const ReorderingTriggerMode = {
  Manual: 1,
  Automatic: 2,
} as const;

export type ReorderingTriggerModeValue =
  (typeof ReorderingTriggerMode)[keyof typeof ReorderingTriggerMode];

/** `ReorderingActionType` */
export const ReorderingActionType = {
  CreateProductionOrder: 1,
  CreatePurchaseRequest: 2,
} as const;

export type ReorderingActionTypeValue =
  (typeof ReorderingActionType)[keyof typeof ReorderingActionType];

/** `GET /api/manufacturing/reordering-rules` row */
export interface ReorderingRuleListItemDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  warehousePublicId: string;
  warehouseCode: string;
  warehouseNameAr: string;
  warehouseNameEn: string;
  minQty: number;
  maxQty: number;
  triggerMode: ReorderingTriggerModeValue;
  actionType: ReorderingActionTypeValue;
  isActive: boolean;
}

/** `GET /api/manufacturing/reordering-rules/{publicId}` */
export interface ReorderingRuleDetailDto extends ReorderingRuleListItemDto {
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface ReorderingRulesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  productPublicId?: string | null;
  warehousePublicId?: string | null;
  includeInactive?: boolean;
}

export interface ReorderingRuleCreatePayload {
  productPublicId: string;
  warehousePublicId: string;
  minQty: number;
  maxQty: number;
  triggerMode: ReorderingTriggerModeValue;
  actionType: ReorderingActionTypeValue;
  isActive: boolean;
}

export interface ReorderingRuleUpdatePayload {
  publicId: string;
  minQty: number;
  maxQty: number;
  triggerMode: ReorderingTriggerModeValue;
  actionType: ReorderingActionTypeValue;
  isActive: boolean;
}
