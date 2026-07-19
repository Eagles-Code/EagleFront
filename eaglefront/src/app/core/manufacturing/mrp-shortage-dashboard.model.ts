import type { ReorderingActionTypeValue } from './reordering-rule.model';

/** `MrpShortageStatusFilter` — query param for shortage-dashboard */
export const MrpShortageStatusFilter = {
  All: 0,
  BelowMinimum: 1,
  ZeroStock: 2,
} as const;

export type MrpShortageStatusFilterValue =
  (typeof MrpShortageStatusFilter)[keyof typeof MrpShortageStatusFilter];

/** `MrpShortageSeverity` — row severity */
export const MrpShortageSeverity = {
  BelowMinimum: 1,
  ZeroStock: 2,
} as const;

export type MrpShortageSeverityValue =
  (typeof MrpShortageSeverity)[keyof typeof MrpShortageSeverity];

/** `MrpShortageSource` */
export const MrpShortageSource = {
  ReorderingRule: 1,
  CatalogMinStock: 2,
  ProductionDemand: 3,
} as const;

export type MrpShortageSourceValue = (typeof MrpShortageSource)[keyof typeof MrpShortageSource];

export interface MrpShortageSummaryDto {
  totalShortages: number;
  criticalZeroCount: number;
}

export interface MrpShortageRowDto {
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  productType: number;
  warehousePublicId: string;
  warehouseCode: string;
  onHandQty: number;
  reservedQty: number;
  availableQty: number;
  minQty: number;
  requiredQty: number;
  actionType: ReorderingActionTypeValue;
  severity: MrpShortageSeverityValue;
  sources: MrpShortageSourceValue[];
  reorderingRulePublicId: string | null;
}

export interface MrpShortageCategoryDistributionDto {
  productType: number;
  count: number;
  percent: number;
}

export interface MrpShortageWeeklyForecastPointDto {
  date: string;
  dayLabelAr: string;
  dayLabelEn: string;
  shortageQty: number;
}

export interface MrpShortageDashboardDto {
  summary: MrpShortageSummaryDto;
  items: {
    items: MrpShortageRowDto[];
    pageNumber: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
  categoryDistribution: MrpShortageCategoryDistributionDto[];
  weeklyForecast: MrpShortageWeeklyForecastPointDto[];
}

export interface MrpShortageDashboardQuery {
  branchPublicId: string;
  warehousePublicId?: string | null;
  search?: string | null;
  shortageStatus?: MrpShortageStatusFilterValue;
  pageNumber?: number;
  pageSize?: number;
  includeInactiveRules?: boolean;
}
