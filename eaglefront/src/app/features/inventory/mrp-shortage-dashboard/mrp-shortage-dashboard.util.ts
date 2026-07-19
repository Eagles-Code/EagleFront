import type { I18nService } from '../../../core/i18n/i18n.service';
import { ProductType } from '../../../core/models/product.model';
import {
  MrpShortageSeverity,
  type MrpShortageRowDto,
  type MrpShortageWeeklyForecastPointDto,
} from '../../../core/manufacturing/mrp-shortage-dashboard.model';
import { ReorderingActionType } from '../../../core/manufacturing/reordering-rule.model';
import { productionDashboardChartBarHeight } from '../../manufacturing/production-performance-dashboard/production-performance-dashboard.util';

export function mrpShortageLocalizedName(
  i18n: I18nService,
  nameAr: string,
  nameEn: string,
): string {
  const primary = i18n.lang() === 'en' ? nameEn : nameAr;
  const fallback = i18n.lang() === 'en' ? nameAr : nameEn;
  return primary?.trim() || fallback?.trim() || '—';
}

export function mrpShortageDayLabel(
  i18n: I18nService,
  point: Pick<MrpShortageWeeklyForecastPointDto, 'dayLabelAr' | 'dayLabelEn'>,
): string {
  return mrpShortageLocalizedName(i18n, point.dayLabelAr, point.dayLabelEn);
}

export function mrpShortageBalanceClass(row: Pick<MrpShortageRowDto, 'availableQty' | 'minQty' | 'severity'>): string {
  if (row.severity === MrpShortageSeverity.ZeroStock || row.availableQty <= 0) {
    return 'msd-balance msd-balance--critical';
  }
  if (row.availableQty < row.minQty) {
    return 'msd-balance msd-balance--warning';
  }
  return 'msd-balance msd-balance--normal';
}

export function mrpShortageActionClass(actionType: MrpShortageRowDto['actionType']): string {
  return actionType === ReorderingActionType.CreateProductionOrder
    ? 'msd-action msd-action--mo'
    : 'msd-action msd-action--po';
}

export function mrpShortageProductTypeLabelKey(productType: number): string {
  switch (productType) {
    case ProductType.RawMaterial:
      return 'inventoryMrpShortageDashboard.productTypeRawMaterial';
    case ProductType.FinishedGood:
      return 'inventoryMrpShortageDashboard.productTypeFinishedGood';
    case ProductType.Consumable:
    case ProductType.StockItem:
      return 'inventoryMrpShortageDashboard.productTypeSpareParts';
    case ProductType.Service:
      return 'inventoryMrpShortageDashboard.productTypeService';
    default:
      return 'inventoryMrpShortageDashboard.productTypeOther';
  }
}

export function mrpShortageForecastChartMax(points: MrpShortageWeeklyForecastPointDto[]): number {
  return points.reduce((max, point) => Math.max(max, point.shortageQty), 0);
}

export function mrpShortageForecastBarHeight(value: number, max: number): number {
  return productionDashboardChartBarHeight(value, max);
}

export function mrpShortageExportCsv(
  rows: MrpShortageRowDto[],
  i18n: I18nService,
  headers: string[],
): string {
  const escape = (value: string | number): string => {
    const s = String(value ?? '');
    if (/[",\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.productCode,
        mrpShortageLocalizedName(i18n, row.productNameAr, row.productNameEn),
        row.warehouseCode,
        row.availableQty,
        row.minQty,
        row.requiredQty,
        row.actionType,
      ]
        .map(escape)
        .join(','),
    );
  }
  return lines.join('\n');
}

export function mrpShortageDownloadCsv(filename: string, content: string): void {
  const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
