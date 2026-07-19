import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  MrpShortageSeverity,
  MrpShortageSource,
  type MrpShortageCategoryDistributionDto,
  type MrpShortageDashboardDto,
  type MrpShortageRowDto,
  type MrpShortageSeverityValue,
  type MrpShortageSourceValue,
  type MrpShortageSummaryDto,
  type MrpShortageWeeklyForecastPointDto,
} from './mrp-shortage-dashboard.model';
import {
  ReorderingActionType,
  type ReorderingActionTypeValue,
} from './reordering-rule.model';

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

function optionalGuid(o: Record<string, unknown>, camel: string, pascal: string): string | null {
  return normalizeGuidString((o[camel] ?? o[pascal]) as string | null | undefined);
}

function obj(o: Record<string, unknown>, camel: string, pascal: string): Record<string, unknown> {
  const v = o[camel] ?? o[pascal];
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

function arr(o: Record<string, unknown>, camel: string, pascal: string): unknown[] {
  const v = o[camel] ?? o[pascal];
  return Array.isArray(v) ? v : [];
}

function enumValue<T extends number>(raw: number, allowed: readonly T[], fallback: T): T {
  return allowed.includes(raw as T) ? (raw as T) : fallback;
}

function normalizeSummary(raw: unknown): MrpShortageSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    totalShortages: num(o, 'totalShortages', 'TotalShortages'),
    criticalZeroCount: num(o, 'criticalZeroCount', 'CriticalZeroCount'),
  };
}

function normalizeSource(raw: unknown): MrpShortageSourceValue {
  const n = Number(raw);
  if (n === MrpShortageSource.CatalogMinStock) {
    return MrpShortageSource.CatalogMinStock;
  }
  if (n === MrpShortageSource.ProductionDemand) {
    return MrpShortageSource.ProductionDemand;
  }
  return MrpShortageSource.ReorderingRule;
}

function normalizeRow(raw: unknown): MrpShortageRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const productPublicId = str(o, 'productPublicId', 'ProductPublicId');
  const warehousePublicId = str(o, 'warehousePublicId', 'WarehousePublicId');
  const actionRaw = num(o, 'actionType', 'ActionType', ReorderingActionType.CreatePurchaseRequest);
  const severityRaw = num(o, 'severity', 'Severity', MrpShortageSeverity.BelowMinimum);
  const sourcesRaw = arr(o, 'sources', 'Sources');

  return {
    productPublicId: normalizeGuidString(productPublicId) || productPublicId,
    productCode: str(o, 'productCode', 'ProductCode'),
    productNameAr: str(o, 'productNameAr', 'ProductNameAr'),
    productNameEn: str(o, 'productNameEn', 'ProductNameEn'),
    productType: num(o, 'productType', 'ProductType', 1),
    warehousePublicId: normalizeGuidString(warehousePublicId) || warehousePublicId,
    warehouseCode: str(o, 'warehouseCode', 'WarehouseCode'),
    onHandQty: num(o, 'onHandQty', 'OnHandQty'),
    reservedQty: num(o, 'reservedQty', 'ReservedQty'),
    availableQty: num(o, 'availableQty', 'AvailableQty'),
    minQty: num(o, 'minQty', 'MinQty'),
    requiredQty: num(o, 'requiredQty', 'RequiredQty'),
    actionType: enumValue<ReorderingActionTypeValue>(
      actionRaw,
      [ReorderingActionType.CreateProductionOrder, ReorderingActionType.CreatePurchaseRequest],
      ReorderingActionType.CreatePurchaseRequest,
    ),
    severity: enumValue<MrpShortageSeverityValue>(
      severityRaw,
      [MrpShortageSeverity.BelowMinimum, MrpShortageSeverity.ZeroStock],
      MrpShortageSeverity.BelowMinimum,
    ),
    sources: sourcesRaw.map((s) => normalizeSource(s)),
    reorderingRulePublicId: optionalGuid(o, 'reorderingRulePublicId', 'ReorderingRulePublicId'),
  };
}

function normalizePagedItems(raw: unknown): MrpShortageDashboardDto['items'] {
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

function normalizeCategory(raw: unknown): MrpShortageCategoryDistributionDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    productType: num(o, 'productType', 'ProductType', 1),
    count: num(o, 'count', 'Count'),
    percent: num(o, 'percent', 'Percent'),
  };
}

function normalizeForecastPoint(raw: unknown): MrpShortageWeeklyForecastPointDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    date: str(o, 'date', 'Date'),
    dayLabelAr: str(o, 'dayLabelAr', 'DayLabelAr'),
    dayLabelEn: str(o, 'dayLabelEn', 'DayLabelEn'),
    shortageQty: num(o, 'shortageQty', 'ShortageQty'),
  };
}

export function normalizeMrpShortageDashboard(raw: unknown): MrpShortageDashboardDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    summary: normalizeSummary(obj(o, 'summary', 'Summary')),
    items: normalizePagedItems(obj(o, 'items', 'Items')),
    categoryDistribution: arr(o, 'categoryDistribution', 'CategoryDistribution').map((row) =>
      normalizeCategory(row),
    ),
    weeklyForecast: arr(o, 'weeklyForecast', 'WeeklyForecast').map((row) => normalizeForecastPoint(row)),
  };
}
