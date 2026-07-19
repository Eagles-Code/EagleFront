import type { I18nService } from '../../../core/i18n/i18n.service';
import {
  ProductionDashboardMaintenanceKind,
  type ProductionDashboardDailyPointDto,
  type ProductionDashboardMaintenanceKindValue,
} from '../../../core/manufacturing/production-performance-dashboard.model';

export function productionDashboardLocalizedName(
  i18n: I18nService,
  nameAr: string,
  nameEn: string,
): string {
  const primary = i18n.lang() === 'en' ? nameEn : nameAr;
  const fallback = i18n.lang() === 'en' ? nameAr : nameEn;
  return primary?.trim() || fallback?.trim() || '—';
}

export function productionDashboardDayLabel(
  i18n: I18nService,
  point: Pick<ProductionDashboardDailyPointDto, 'dayLabelAr' | 'dayLabelEn'>,
): string {
  return productionDashboardLocalizedName(i18n, point.dayLabelAr, point.dayLabelEn);
}

export function productionDashboardTrendClass(
  value: number,
  invertImprovement = false,
): string {
  const effective = invertImprovement ? -value : value;
  if (effective > 0) {
    return 'mpd-kpi__trend mpd-kpi__trend--up';
  }
  if (effective < 0) {
    return 'mpd-kpi__trend mpd-kpi__trend--down';
  }
  return 'mpd-kpi__trend mpd-kpi__trend--flat';
}

export function productionDashboardOeeBarClass(percent: number): string {
  if (percent >= 85) {
    return 'mpd-oee-bar__fill mpd-oee-bar__fill--good';
  }
  if (percent >= 70) {
    return 'mpd-oee-bar__fill mpd-oee-bar__fill--caution';
  }
  return 'mpd-oee-bar__fill mpd-oee-bar__fill--danger';
}

export function productionDashboardChartBarHeight(value: number, max: number): number {
  if (max <= 0) {
    return value > 0 ? 100 : 8;
  }
  return Math.max(8, Math.round((value / max) * 100));
}

export function productionDashboardChartMax(
  points: Pick<ProductionDashboardDailyPointDto, 'actualQty' | 'targetQty'>[],
): number {
  return points.reduce((max, point) => Math.max(max, point.actualQty, point.targetQty), 0);
}

export function productionDashboardMaintenanceKindKey(
  kind: ProductionDashboardMaintenanceKindValue,
): string {
  switch (kind) {
    case ProductionDashboardMaintenanceKind.Preventive:
      return 'manufacturingProductionPerformanceDashboard.maintenancePreventive';
    case ProductionDashboardMaintenanceKind.Completed:
      return 'manufacturingProductionPerformanceDashboard.maintenanceCompleted';
    default:
      return 'manufacturingProductionPerformanceDashboard.maintenanceEmergency';
  }
}

export function productionDashboardMaintenanceKindClass(
  kind: ProductionDashboardMaintenanceKindValue,
): string {
  switch (kind) {
    case ProductionDashboardMaintenanceKind.Preventive:
      return 'mpd-maintenance mpd-maintenance--preventive';
    case ProductionDashboardMaintenanceKind.Completed:
      return 'mpd-maintenance mpd-maintenance--completed';
    default:
      return 'mpd-maintenance mpd-maintenance--emergency';
  }
}

export function productionDashboardScrapTagClass(index: number): string {
  switch (index) {
    case 0:
      return 'mpd-scrap-tag mpd-scrap-tag--danger';
    case 1:
      return 'mpd-scrap-tag mpd-scrap-tag--caution';
    default:
      return 'mpd-scrap-tag mpd-scrap-tag--info';
  }
}

export function productionDashboardFormatTrend(
  i18n: I18nService,
  value: number,
  suffixKey: string,
): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString(i18n.lang() === 'ar' ? 'ar-EG' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return i18n.translate(suffixKey, { value: `${sign}${formatted}` });
}
