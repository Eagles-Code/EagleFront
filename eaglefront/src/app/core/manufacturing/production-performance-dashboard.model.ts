export const ProductionDashboardMaintenanceKind = {
  Emergency: 1,
  Preventive: 2,
  Completed: 3,
} as const;

export type ProductionDashboardMaintenanceKindValue =
  (typeof ProductionDashboardMaintenanceKind)[keyof typeof ProductionDashboardMaintenanceKind];

export interface ProductionPerformanceKpiDto {
  totalProductionQty: number;
  totalProductionTrendPercent: number;
  goalAchievementPercent: number;
  goalAchievementTrendPercent: number;
  scrapRatePercent: number;
  scrapRateTrendPercent: number;
  leadTimeDays: number;
  leadTimeTrendPercent: number;
}

export interface ProductionDashboardDailyPointDto {
  date: string;
  dayLabelAr: string;
  dayLabelEn: string;
  actualQty: number;
  targetQty: number;
}

export interface ProductionDashboardWorkCenterOeeDto {
  workCenterPublicId: string;
  workCenterCode: string;
  workCenterNameAr: string;
  workCenterNameEn: string;
  oeePercentage: number;
}

export interface ProductionDashboardScrapCauseDto {
  reasonCode: string;
  labelAr: string;
  labelEn: string;
  percentage: number;
}

export interface ProductionDashboardMaintenanceItemDto {
  kind: ProductionDashboardMaintenanceKindValue;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  assetPublicId: string | null;
  workOrderPublicId: string | null;
}

export interface ProductionDashboardActiveOperatorDto {
  userPublicId: string;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  roleEn: string;
  workCenterNameAr: string;
  workCenterNameEn: string;
  workCenterPublicId: string;
}

export interface ProductionPerformanceDashboardDto {
  kpis: ProductionPerformanceKpiDto;
  dailyProduction: ProductionDashboardDailyPointDto[];
  workCenterOee: ProductionDashboardWorkCenterOeeDto[];
  scrapCauses: ProductionDashboardScrapCauseDto[];
  maintenanceItems: ProductionDashboardMaintenanceItemDto[];
  activeOperators: ProductionDashboardActiveOperatorDto[];
  activeOperatorCount: number;
  fromDate: string;
  toDate: string;
}

export type ProductionDashboardPeriodDays = 7 | 14 | 30 | 60 | 90;
