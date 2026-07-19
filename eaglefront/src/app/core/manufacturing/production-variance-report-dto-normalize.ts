import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  ProductionVarianceReasonKind,
  type ProductionVarianceDashboardDto,
  type ProductionVarianceInsightsDto,
  type ProductionVarianceReasonDistributionDto,
  type ProductionVarianceReasonKindValue,
  type ProductionVarianceReportRowDto,
  type ProductionVarianceSummaryDto,
  type ProductionVarianceWeeklyTrendPointDto,
} from './production-variance-report.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v);
}

function num(o: Record<string, unknown>, camel: string, pascal: string, fallback = 0): number {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return fallback;
  }
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function obj(o: Record<string, unknown>, camel: string, pascal: string): Record<string, unknown> {
  const v = o[camel] ?? o[pascal];
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

function arr(o: Record<string, unknown>, camel: string, pascal: string): unknown[] {
  const v = o[camel] ?? o[pascal];
  return Array.isArray(v) ? v : [];
}

function normalizeReasonKind(raw: number): ProductionVarianceReasonKindValue {
  if (raw === ProductionVarianceReasonKind.Labor) {
    return ProductionVarianceReasonKind.Labor;
  }
  if (raw === ProductionVarianceReasonKind.Overhead) {
    return ProductionVarianceReasonKind.Overhead;
  }
  if (raw === ProductionVarianceReasonKind.Other) {
    return ProductionVarianceReasonKind.Other;
  }
  return ProductionVarianceReasonKind.Material;
}

function normalizeSummary(raw: unknown): ProductionVarianceSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalPlanned: num(o, 'totalPlanned', 'TotalPlanned'),
    totalActual: num(o, 'totalActual', 'TotalActual'),
    netVariance: num(o, 'netVariance', 'NetVariance'),
    variancePercent: num(o, 'variancePercent', 'VariancePercent'),
    analyzedOrderCount: num(o, 'analyzedOrderCount', 'AnalyzedOrderCount'),
  };
}

function normalizeRow(raw: unknown): ProductionVarianceReportRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const productionOrderPublicId = str(o, 'productionOrderPublicId', 'ProductionOrderPublicId');
  const productPublicId = str(o, 'productPublicId', 'ProductPublicId');

  return {
    productionOrderPublicId: normalizeGuidString(productionOrderPublicId) || productionOrderPublicId,
    documentNo: str(o, 'documentNo', 'DocumentNo'),
    status: num(o, 'status', 'Status', 1),
    productPublicId: normalizeGuidString(productPublicId) || productPublicId,
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    plannedQty: num(o, 'plannedQty', 'PlannedQty'),
    actualProducedQty: num(o, 'actualProducedQty', 'ActualProducedQty'),
    totalPlanned: num(o, 'totalPlanned', 'TotalPlanned'),
    totalActual: num(o, 'totalActual', 'TotalActual'),
    varianceAmount: num(o, 'varianceAmount', 'VarianceAmount'),
    variancePercent: num(o, 'variancePercent', 'VariancePercent'),
    materialCost: num(o, 'materialCost', 'MaterialCost'),
    laborCost: num(o, 'laborCost', 'LaborCost'),
    overheadCost: num(o, 'overheadCost', 'OverheadCost'),
    receivedCost: num(o, 'receivedCost', 'ReceivedCost'),
  };
}

function normalizePagedItems(raw: unknown): ProductionVarianceDashboardDto['items'] {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawItems = arr(o, 'items', 'Items');
  const items = rawItems.map((row) => normalizeRow(row));
  const pageSize = num(o, 'pageSize', 'PageSize', 10);
  const totalCount = num(o, 'totalCount', 'TotalCount', items.length);
  let totalPages = num(o, 'totalPages', 'TotalPages', 0);
  if (totalPages <= 0 && pageSize > 0 && totalCount > 0) {
    totalPages = Math.ceil(totalCount / pageSize);
  }

  return {
    items,
    pageNumber: num(o, 'pageNumber', 'PageNumber', 1),
    pageSize,
    totalCount,
    totalPages,
  };
}

function normalizeReason(raw: unknown): ProductionVarianceReasonDistributionDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    kind: normalizeReasonKind(num(o, 'kind', 'Kind', ProductionVarianceReasonKind.Material)),
    percent: num(o, 'percent', 'Percent'),
  };
}

function normalizeTrendPoint(raw: unknown): ProductionVarianceWeeklyTrendPointDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    weekLabel: str(o, 'weekLabel', 'WeekLabel'),
    plannedAmount: num(o, 'plannedAmount', 'PlannedAmount'),
    actualAmount: num(o, 'actualAmount', 'ActualAmount'),
  };
}

function normalizeInsights(raw: unknown): ProductionVarianceInsightsDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const paramsRaw = obj(o, 'params', 'Params');
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(paramsRaw)) {
    if (value !== null && value !== undefined) {
      params[key] = String(value);
    }
  }

  return {
    insightKey: str(o, 'insightKey', 'InsightKey'),
    params,
  };
}

export function normalizeProductionVarianceDashboard(raw: unknown): ProductionVarianceDashboardDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    summary: normalizeSummary(obj(o, 'summary', 'Summary')),
    items: normalizePagedItems(obj(o, 'items', 'Items')),
    reasonDistribution: arr(o, 'reasonDistribution', 'ReasonDistribution').map((row) =>
      normalizeReason(row),
    ),
    weeklyTrend: arr(o, 'weeklyTrend', 'WeeklyTrend').map((row) => normalizeTrendPoint(row)),
    insights: normalizeInsights(obj(o, 'insights', 'Insights')),
  };
}
