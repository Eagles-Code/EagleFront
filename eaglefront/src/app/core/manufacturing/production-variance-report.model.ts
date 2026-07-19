/** `ProductionVarianceStatusGroup` — query param for production-variance report */
export const ProductionVarianceStatusGroup = {
  All: 0,
  Completed: 1,
  InProgress: 2,
} as const;

export type ProductionVarianceStatusGroupValue =
  (typeof ProductionVarianceStatusGroup)[keyof typeof ProductionVarianceStatusGroup];

/** `ProductionVarianceReasonKind` */
export const ProductionVarianceReasonKind = {
  Material: 1,
  Labor: 2,
  Overhead: 3,
  Other: 4,
} as const;

export type ProductionVarianceReasonKindValue =
  (typeof ProductionVarianceReasonKind)[keyof typeof ProductionVarianceReasonKind];

export type ProductionVariancePeriodPreset =
  | 'currentQuarter'
  | 'lastMonth'
  | 'currentYear'
  | 'last90Days';

export interface ProductionVarianceSummaryDto {
  totalPlanned: number;
  totalActual: number;
  netVariance: number;
  variancePercent: number;
  analyzedOrderCount: number;
}

export interface ProductionVarianceReportRowDto {
  productionOrderPublicId: string;
  documentNo: string;
  status: number;
  productPublicId: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  plannedQty: number;
  actualProducedQty: number;
  totalPlanned: number;
  totalActual: number;
  varianceAmount: number;
  variancePercent: number;
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  receivedCost: number;
}

export interface ProductionVarianceReasonDistributionDto {
  kind: ProductionVarianceReasonKindValue;
  percent: number;
}

export interface ProductionVarianceWeeklyTrendPointDto {
  weekLabel: string;
  plannedAmount: number;
  actualAmount: number;
}

export interface ProductionVarianceInsightsDto {
  insightKey: string;
  params: Record<string, string>;
}

export interface ProductionVarianceDashboardDto {
  summary: ProductionVarianceSummaryDto;
  items: {
    items: ProductionVarianceReportRowDto[];
    pageNumber: number;
    pageSize: number;
    totalCount: number;
    totalPages: number;
  };
  reasonDistribution: ProductionVarianceReasonDistributionDto[];
  weeklyTrend: ProductionVarianceWeeklyTrendPointDto[];
  insights: ProductionVarianceInsightsDto;
}

export interface ProductionVarianceReportQuery {
  branchPublicId: string;
  fromDate?: string | null;
  toDate?: string | null;
  statusGroup?: ProductionVarianceStatusGroupValue;
  search?: string | null;
  pageNumber?: number;
  pageSize?: number;
}
