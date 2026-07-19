import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import {
  OeeAlertSeverity,
  OeeWorkCenterStatus,
  type OeeAlertDto,
  type OeeAlertSeverityValue,
  type OeeDashboardDto,
  type OeeDashboardSummaryDto,
  type OeeTrendPointDto,
  type OeeWorkCenterRowDto,
  type OeeWorkCenterStatusValue,
} from './oee-report.model';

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

function normalizeStatus(raw: number): OeeWorkCenterStatusValue {
  if (raw === OeeWorkCenterStatus.Operating) {
    return OeeWorkCenterStatus.Operating;
  }
  if (raw === OeeWorkCenterStatus.Maintenance) {
    return OeeWorkCenterStatus.Maintenance;
  }
  if (raw === OeeWorkCenterStatus.Stopped) {
    return OeeWorkCenterStatus.Stopped;
  }
  return OeeWorkCenterStatus.Idle;
}

function normalizeSeverity(raw: number): OeeAlertSeverityValue {
  return raw === OeeAlertSeverity.Critical
    ? OeeAlertSeverity.Critical
    : OeeAlertSeverity.Warning;
}

function normalizeSummary(raw: unknown): OeeDashboardSummaryDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    averageOeePercent: num(o, 'averageOeePercent', 'AverageOeePercent'),
    averageAvailabilityPercent: num(o, 'averageAvailabilityPercent', 'AverageAvailabilityPercent'),
    averagePerformancePercent: num(o, 'averagePerformancePercent', 'AveragePerformancePercent'),
    averageQualityPercent: num(o, 'averageQualityPercent', 'AverageQualityPercent'),
    oeeTrendPercent: num(o, 'oeeTrendPercent', 'OeeTrendPercent'),
    targetOeePercent: num(o, 'targetOeePercent', 'TargetOeePercent', 85),
    lowestOeePercent: num(o, 'lowestOeePercent', 'LowestOeePercent'),
    highestOeePercent: num(o, 'highestOeePercent', 'HighestOeePercent'),
  };
}

function normalizeTrendPoint(raw: unknown): OeeTrendPointDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    date: str(o, 'date', 'Date'),
    oeePercent: num(o, 'oeePercent', 'OeePercent'),
  };
}

function normalizeRow(raw: unknown): OeeWorkCenterRowDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const workCenterPublicId = str(o, 'workCenterPublicId', 'WorkCenterPublicId');
  const lastUpdatedRaw = o['lastUpdatedAt'] ?? o['LastUpdatedAt'];

  return {
    workCenterPublicId: normalizeGuidString(workCenterPublicId) || workCenterPublicId,
    workCenterCode: str(o, 'workCenterCode', 'WorkCenterCode'),
    workCenterNameAr: str(o, 'workCenterNameAr', 'WorkCenterNameAr'),
    workCenterNameEn: str(o, 'workCenterNameEn', 'WorkCenterNameEn'),
    status: normalizeStatus(num(o, 'status', 'Status', OeeWorkCenterStatus.Idle)),
    utilizationPercent: num(o, 'utilizationPercent', 'UtilizationPercentage'),
    availabilityPercent: num(o, 'availabilityPercent', 'AvailabilityPercentage'),
    performancePercent: num(o, 'performancePercent', 'PerformancePercentage'),
    qualityPercent: num(o, 'qualityPercent', 'QualityPercentage'),
    oeePercent: num(o, 'oeePercent', 'OeePercent'),
    lastUpdatedAt:
      lastUpdatedRaw === null || lastUpdatedRaw === undefined ? null : String(lastUpdatedRaw),
  };
}

function normalizeAlert(raw: unknown): OeeAlertDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const workCenterPublicId = str(o, 'workCenterPublicId', 'WorkCenterPublicId');

  return {
    severity: normalizeSeverity(num(o, 'severity', 'Severity', OeeAlertSeverity.Warning)),
    workCenterPublicId: normalizeGuidString(workCenterPublicId) || workCenterPublicId,
    workCenterNameAr: str(o, 'workCenterNameAr', 'WorkCenterNameAr'),
    workCenterNameEn: str(o, 'workCenterNameEn', 'WorkCenterNameEn'),
    messageAr: str(o, 'messageAr', 'MessageAr'),
    messageEn: str(o, 'messageEn', 'MessageEn'),
    occurredAt: str(o, 'occurredAt', 'OccurredAt'),
  };
}

function normalizePagedItems(raw: unknown): OeeDashboardDto['items'] {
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

export function normalizeOeeDashboard(raw: unknown): OeeDashboardDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    summary: normalizeSummary(obj(o, 'summary', 'Summary')),
    trend: arr(o, 'trend', 'Trend').map((row) => normalizeTrendPoint(row)),
    items: normalizePagedItems(obj(o, 'items', 'Items')),
    alerts: arr(o, 'alerts', 'Alerts').map((row) => normalizeAlert(row)),
  };
}
