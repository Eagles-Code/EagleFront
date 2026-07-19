/** BomType enum — matches backend */
export const BomType = {
  Production: 1,
  Kit: 2,
} as const;
export type BomTypeValue = (typeof BomType)[keyof typeof BomType];

/** BomStatus enum — matches backend */
export const BomStatus = {
  Draft: 1,
  Approved: 2,
  Obsolete: 3,
} as const;
export type BomStatusValue = (typeof BomStatus)[keyof typeof BomStatus];

/** RoutingOperationStatus enum — matches backend */
export const RoutingOperationStatus = {
  Active: 1,
  UnderReview: 2,
} as const;
export type RoutingOperationStatusValue = (typeof RoutingOperationStatus)[keyof typeof RoutingOperationStatus];

/** BomRoutingNoteAccentKind enum — matches backend */
export const BomRoutingNoteAccentKind = {
  Primary: 1,
  Secondary: 2,
} as const;
export type BomRoutingNoteAccentKindValue =
  (typeof BomRoutingNoteAccentKind)[keyof typeof BomRoutingNoteAccentKind];

/** `GET /api/manufacturing/boms` row */
export interface BomListItemDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  version: number;
  bomType: BomTypeValue;
  status: BomStatusValue;
  yieldQty: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface BomLineDetailDto {
  publicId: string;
  componentProductPublicId: string;
  componentProductCode: string;
  componentProductNameAr: string;
  componentProductNameEn: string;
  componentVariantPublicId: string | null;
  qty: number;
  unitPublicId: string;
  scrapPercentage: number;
  isByProduct: boolean;
  costSharePercentage: number;
  sortOrder: number;
}

export interface BomRoutingOperationDetailDto {
  publicId: string;
  sequenceNo: number;
  workCenterPublicId: string;
  workCenterCode: string;
  workCenterNameAr: string;
  workCenterNameEn: string;
  nameAr: string;
  nameEn: string;
  setupTimeMinutes: number;
  runTimeMinutesPerUnit: number;
  status: RoutingOperationStatusValue;
}

/** `GET /api/manufacturing/boms/{publicId}` */
export interface BomDetailDto {
  publicId: string;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productVariantPublicId: string | null;
  version: number;
  bomType: BomTypeValue;
  status: BomStatusValue;
  yieldQty: number;
  yieldUnitPublicId: string;
  yieldUnitNameAr: string;
  yieldUnitNameEn: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
  lines: BomLineDetailDto[];
  operations: BomRoutingOperationDetailDto[];
}

export interface BomsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  productPublicId?: string | null;
  status?: BomStatusValue | null;
  bomType?: BomTypeValue | null;
}

export interface BomLinePayload {
  componentProductPublicId: string;
  componentVariantPublicId: string | null;
  qty: number;
  unitPublicId: string;
  scrapPercentage: number;
  isByProduct: boolean;
  costSharePercentage: number;
  sortOrder: number;
}

export interface BomRoutingOperationPayload {
  sequenceNo: number;
  workCenterPublicId: string;
  nameAr: string;
  nameEn: string;
  setupTimeMinutes: number;
  runTimeMinutesPerUnit: number;
  status: RoutingOperationStatusValue;
}

export interface BomCreatePayload {
  productPublicId: string;
  productVariantPublicId: string | null;
  bomType: BomTypeValue;
  yieldQty: number;
  yieldUnitPublicId: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
  lines: BomLinePayload[];
  operations: BomRoutingOperationPayload[];
}

export interface BomUpdatePayload {
  yieldQty: number;
  yieldUnitPublicId: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
  lines: BomLinePayload[];
  operations: BomRoutingOperationPayload[];
}

export interface ExplodedBomLineDto {
  componentProductPublicId: string;
  componentProductCode: string;
  componentProductNameAr: string;
  componentProductNameEn: string;
  componentVariantPublicId: string | null;
  qty: number;
  unitPublicId: string;
  isByProduct: boolean;
  costSharePercentage: number;
  level: number;
}

export interface BomCostSimulatorLineDto {
  componentProductPublicId: string;
  componentProductCode: string;
  componentProductNameAr: string;
  componentProductNameEn: string;
  qty: number;
  unitCost: number;
  extendedCost: number;
  isByProduct: boolean;
  level: number;
  unitPublicId: string | null;
  availableQty: number | null;
  reorderQty: number | null;
  inventoryStatus: BomCostSimulatorInventoryStatusValue;
}

export const BomCostSimulatorInventoryStatus = {
  NotTracked: 1,
  Available: 2,
  Low: 3,
} as const;

export type BomCostSimulatorInventoryStatusValue =
  (typeof BomCostSimulatorInventoryStatus)[keyof typeof BomCostSimulatorInventoryStatus];

export interface BomCostSimulatorRoutingLineDto {
  sequenceNo: number;
  operationNameAr: string;
  operationNameEn: string;
  workCenterNameAr: string;
  workCenterNameEn: string;
  plannedHours: number;
  hourlyLaborRate: number;
  hourlyOverheadRate: number;
  plannedLaborCost: number;
  plannedOverheadCost: number;
  totalOperationCost: number;
}

export interface BomCostSimulatorCostDistributionDto {
  materials: number;
  operations: number;
  waste: number;
}

export const BomCostSimulatorInsightKind = {
  PriceFluctuation: 1,
  CostOptimization: 2,
  LowStock: 3,
} as const;

export type BomCostSimulatorInsightKindValue =
  (typeof BomCostSimulatorInsightKind)[keyof typeof BomCostSimulatorInsightKind];

export interface BomCostSimulatorInsightDto {
  kind: BomCostSimulatorInsightKindValue;
  messageKey: string;
  params: Record<string, string>;
}

export interface BomCostSimulatorResultDto {
  bomPublicId: string;
  bomVersion: number;
  quantity: number;
  totalMaterialCost: number;
  totalLaborCost: number;
  totalOverheadCost: number;
  totalCost: number;
  lines: BomCostSimulatorLineDto[];
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  yieldQty: number;
  salePrice: number;
  theoreticalProfitMarginPercent: number | null;
  targetProfitMarginPercent: number;
  byProductCredit: number;
  unitCostPerFinishedGood: number;
  lastUpdatedAt: string;
  routingLines: BomCostSimulatorRoutingLineDto[];
  costDistribution: BomCostSimulatorCostDistributionDto;
  insights: BomCostSimulatorInsightDto[];
  materialCostTrendPercent: number | null;
}

export interface BomMaterialUnitCostOverridePayload {
  componentProductPublicId: string;
  unitCost: number;
}

export interface BomWorkCenterRateOverridePayload {
  workCenterPublicId: string;
  hourlyLaborRate: number;
  hourlyOverheadRate: number;
}

export interface CalculateBomCostSimulatorPayload {
  bomPublicId: string;
  quantity: number;
  asOfDate?: string | null;
  branchPublicId?: string | null;
  materialUnitCostOverrides?: BomMaterialUnitCostOverridePayload[];
  workCenterRateOverrides?: BomWorkCenterRateOverridePayload[];
}

export interface SaveBomCostSimulationPayload {
  branchPublicId: string;
  bomPublicId: string;
  quantity: number;
  asOfDate?: string | null;
  name?: string | null;
  snapshot: BomCostSimulatorResultDto;
  overridesJson?: string | null;
}

export interface BomCostSimulationListItemDto {
  publicId: string;
  name: string | null;
  bomPublicId: string;
  bomVersion: number;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  quantity: number;
  totalCost: number;
  createdAt: string;
}

export interface BomCostSimulationDetailDto {
  publicId: string;
  name: string | null;
  branchPublicId: string;
  bomPublicId: string;
  bomVersion: number;
  productPublicId: string;
  quantity: number;
  asOfDate: string | null;
  snapshot: BomCostSimulatorResultDto;
  overridesJson: string | null;
  createdAt: string;
}

export interface BomCostSimulationsListQuery {
  branchPublicId?: string | null;
  bomPublicId?: string | null;
  pageNumber?: number;
  pageSize?: number;
}

/** `GET /api/manufacturing/boms/resolve` */
export interface ResolvedBomDto {
  publicId: string;
  productPublicId: string;
  productVariantPublicId: string | null;
  version: number;
  bomType: BomTypeValue;
  status: BomStatusValue;
  yieldQty: number;
  yieldUnitPublicId: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  isActive: boolean;
}

/** Router state for clone-as-new-version */
export interface BomCloneState {
  sourcePublicId: string;
}
