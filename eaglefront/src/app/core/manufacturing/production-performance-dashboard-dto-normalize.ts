import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  ProductionDashboardMaintenanceKind,
  type ProductionDashboardActiveOperatorDto,
  type ProductionDashboardDailyPointDto,
  type ProductionDashboardMaintenanceItemDto,
  type ProductionDashboardMaintenanceKindValue,
  type ProductionDashboardScrapCauseDto,
  type ProductionDashboardWorkCenterOeeDto,
  type ProductionPerformanceDashboardDto,
  type ProductionPerformanceKpiDto,
} from './production-performance-dashboard.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined || v === '') {
    return defaultValue;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : defaultValue;
}

function optionalGuid(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  const v = o[camel] ?? o[pascal];
  return normalizeGuidString(v as string | null | undefined);
}

function obj(o: Record<string, unknown>, camel: string, pascal: string): Record<string, unknown> {
  const v = o[camel] ?? o[pascal];
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

function arr(o: Record<string, unknown>, camel: string, pascal: string): unknown[] {
  const v = o[camel] ?? o[pascal];
  return Array.isArray(v) ? v : [];
}

function maintenanceKind(raw: unknown): ProductionDashboardMaintenanceKindValue {
  const n = Number(raw);
  if (n === ProductionDashboardMaintenanceKind.Preventive) {
    return ProductionDashboardMaintenanceKind.Preventive;
  }
  if (n === ProductionDashboardMaintenanceKind.Completed) {
    return ProductionDashboardMaintenanceKind.Completed;
  }
  return ProductionDashboardMaintenanceKind.Emergency;
}

function normalizeKpis(raw: unknown): ProductionPerformanceKpiDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalProductionQty: num(o, 'totalProductionQty', 'TotalProductionQty'),
    totalProductionTrendPercent: num(o, 'totalProductionTrendPercent', 'TotalProductionTrendPercent'),
    goalAchievementPercent: num(o, 'goalAchievementPercent', 'GoalAchievementPercent'),
    goalAchievementTrendPercent: num(o, 'goalAchievementTrendPercent', 'GoalAchievementTrendPercent'),
    scrapRatePercent: num(o, 'scrapRatePercent', 'ScrapRatePercent'),
    scrapRateTrendPercent: num(o, 'scrapRateTrendPercent', 'ScrapRateTrendPercent'),
    leadTimeDays: num(o, 'leadTimeDays', 'LeadTimeDays'),
    leadTimeTrendPercent: num(o, 'leadTimeTrendPercent', 'LeadTimeTrendPercent'),
  };
}

function normalizeDailyPoint(raw: unknown): ProductionDashboardDailyPointDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    date: str(o, 'date', 'Date'),
    dayLabelAr: str(o, 'dayLabelAr', 'DayLabelAr'),
    dayLabelEn: str(o, 'dayLabelEn', 'DayLabelEn'),
    actualQty: num(o, 'actualQty', 'ActualQty'),
    targetQty: num(o, 'targetQty', 'TargetQty'),
  };
}

function normalizeWorkCenterOee(raw: unknown): ProductionDashboardWorkCenterOeeDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    workCenterPublicId: optionalGuid(o, 'workCenterPublicId', 'WorkCenterPublicId') ?? '',
    workCenterCode: str(o, 'workCenterCode', 'WorkCenterCode'),
    workCenterNameAr: str(o, 'workCenterNameAr', 'WorkCenterNameAr'),
    workCenterNameEn: str(o, 'workCenterNameEn', 'WorkCenterNameEn'),
    oeePercentage: num(o, 'oeePercentage', 'OeePercentage'),
  };
}

function normalizeScrapCause(raw: unknown): ProductionDashboardScrapCauseDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    reasonCode: str(o, 'reasonCode', 'ReasonCode'),
    labelAr: str(o, 'labelAr', 'LabelAr'),
    labelEn: str(o, 'labelEn', 'LabelEn'),
    percentage: num(o, 'percentage', 'Percentage'),
  };
}

function normalizeMaintenanceItem(raw: unknown): ProductionDashboardMaintenanceItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    kind: maintenanceKind(o['kind'] ?? o['Kind']),
    titleAr: str(o, 'titleAr', 'TitleAr'),
    titleEn: str(o, 'titleEn', 'TitleEn'),
    subtitleAr: str(o, 'subtitleAr', 'SubtitleAr'),
    subtitleEn: str(o, 'subtitleEn', 'SubtitleEn'),
    assetPublicId: optionalGuid(o, 'assetPublicId', 'AssetPublicId'),
    workOrderPublicId: optionalGuid(o, 'workOrderPublicId', 'WorkOrderPublicId'),
  };
}

function normalizeActiveOperator(raw: unknown): ProductionDashboardActiveOperatorDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    userPublicId:
      normalizeGuidString((o['userPublicId'] ?? o['UserPublicId']) as string | null | undefined) ?? '',
    nameAr: str(o, 'nameAr', 'NameAr'),
    nameEn: str(o, 'nameEn', 'NameEn'),
    roleAr: str(o, 'roleAr', 'RoleAr'),
    roleEn: str(o, 'roleEn', 'RoleEn'),
    workCenterNameAr: str(o, 'workCenterNameAr', 'WorkCenterNameAr'),
    workCenterNameEn: str(o, 'workCenterNameEn', 'WorkCenterNameEn'),
    workCenterPublicId: optionalGuid(o, 'workCenterPublicId', 'WorkCenterPublicId') ?? '',
  };
}

export function normalizeProductionPerformanceDashboard(raw: unknown): ProductionPerformanceDashboardDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    kpis: normalizeKpis(obj(o, 'kpis', 'Kpis')),
    dailyProduction: arr(o, 'dailyProduction', 'DailyProduction').map(normalizeDailyPoint),
    workCenterOee: arr(o, 'workCenterOee', 'WorkCenterOee').map(normalizeWorkCenterOee),
    scrapCauses: arr(o, 'scrapCauses', 'ScrapCauses').map(normalizeScrapCause),
    maintenanceItems: arr(o, 'maintenanceItems', 'MaintenanceItems').map(normalizeMaintenanceItem),
    activeOperators: arr(o, 'activeOperators', 'ActiveOperators').map(normalizeActiveOperator),
    activeOperatorCount: num(o, 'activeOperatorCount', 'ActiveOperatorCount'),
    fromDate: str(o, 'fromDate', 'FromDate'),
    toDate: str(o, 'toDate', 'ToDate'),
  };
}
