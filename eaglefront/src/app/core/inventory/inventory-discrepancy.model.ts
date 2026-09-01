export const InventoryDiscrepancyStatus = {
  Open: 1,
  UnderInvestigation: 2,
  Resolved: 3,
  Closed: 4,
} as const;

export type InventoryDiscrepancyStatusValue =
  (typeof InventoryDiscrepancyStatus)[keyof typeof InventoryDiscrepancyStatus];

export const DiscrepancyResolutionType = {
  ResendMissingItems: 1,
  CancelMissingItems: 2,
  MoveToTransit: 3,
  AcceptReceivedOnly: 4,
  ReturnToSource: 5,
  InventoryAdjustment: 6,
} as const;

export type DiscrepancyResolutionTypeValue =
  (typeof DiscrepancyResolutionType)[keyof typeof DiscrepancyResolutionType];

export interface DiscrepancyListItemDto {
  publicId: string;
  code: string;
  status: InventoryDiscrepancyStatusValue;
  resolutionType: DiscrepancyResolutionTypeValue | null;
  detectedAt: string;
  transferPublicId: string;
  transferCode: string;
}

export interface DiscrepanciesListQuery {
  status?: InventoryDiscrepancyStatusValue | null;
  fromUtc?: string | null;
  toUtc?: string | null;
}

export interface DiscrepancyLineDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  sentQty: number;
  receivedQty: number;
  differenceQty: number;
}

export interface DiscrepancyCommentDto {
  publicId: string;
  comment: string;
  createdByName: string;
  createdAt: string;
}

export interface DiscrepancyDetailDto {
  publicId: string;
  code: string;
  status: InventoryDiscrepancyStatusValue;
  resolutionType: DiscrepancyResolutionTypeValue | null;
  resolutionNotes: string | null;
  detectedAt: string;
  resolvedAt: string | null;
  transferPublicId: string;
  transferCode: string;
  fromWarehousePublicId: string;
  fromWarehouseCode: string;
  fromWarehouseNameAr: string;
  fromWarehouseNameEn: string;
  toWarehousePublicId: string;
  toWarehouseCode: string;
  toWarehouseNameAr: string;
  toWarehouseNameEn: string;
  lines: DiscrepancyLineDto[];
  comments: DiscrepancyCommentDto[];
}
