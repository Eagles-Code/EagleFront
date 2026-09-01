import type { I18nService } from '../../../core/i18n/i18n.service';
import {
  BomCostSimulatorInventoryStatus,
  type BomCostSimulatorCostDistributionDto,
  type BomCostSimulatorInsightDto,
  type BomCostSimulatorLineDto,
  type BomCostSimulatorResultDto,
} from '../../../core/manufacturing/bom.model';
import {
  formatProductionCostAmount,
  type ProductionCostFormatContext,
} from '../../../core/currency/money-format.util';

export function bomCostSimulatorLocalizedName(
  i18n: I18nService,
  nameAr: string,
  nameEn: string,
): string {
  const primary = i18n.lang() === 'en' ? nameEn : nameAr;
  const fallback = i18n.lang() === 'en' ? nameAr : nameEn;
  return primary?.trim() || fallback?.trim() || '—';
}

export function bomCostSimulatorFormatMoney(value: number, ctx: ProductionCostFormatContext): string {
  return formatProductionCostAmount(value, ctx);
}

export function bomCostSimulatorFormatPercent(value: number | null | undefined, i18n: I18nService): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const formatted = value.toLocaleString(i18n.lang() === 'ar' ? 'ar-EG' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return `${formatted}%`;
}

export function bomCostSimulatorTrendClass(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return 'mbcs-kpi__hint';
  }
  if (value > 0) {
    return 'mbcs-kpi__hint mbcs-kpi__hint--danger';
  }
  if (value < 0) {
    return 'mbcs-kpi__hint mbcs-kpi__hint--ok';
  }
  return 'mbcs-kpi__hint';
}

export function bomCostSimulatorInventoryBadgeClass(
  status: BomCostSimulatorLineDto['inventoryStatus'],
): string {
  switch (status) {
    case BomCostSimulatorInventoryStatus.Low:
      return 'mbcs-badge mbcs-badge--danger';
    case BomCostSimulatorInventoryStatus.Available:
      return 'mbcs-badge mbcs-badge--ok';
    default:
      return 'mbcs-badge mbcs-badge--muted';
  }
}

export function bomCostSimulatorInventoryLabelKey(
  line: BomCostSimulatorLineDto,
): string {
  switch (line.inventoryStatus) {
    case BomCostSimulatorInventoryStatus.Low:
      return 'manufacturingBomCostSimulator.stockLow';
    case BomCostSimulatorInventoryStatus.Available:
      return 'manufacturingBomCostSimulator.stockAvailable';
    default:
      return 'manufacturingBomCostSimulator.stockNotTracked';
  }
}

export function bomCostSimulatorDistributionMax(
  distribution: BomCostSimulatorCostDistributionDto,
): number {
  return Math.max(distribution.materials, distribution.operations, distribution.waste, 1);
}

export function bomCostSimulatorChartBarHeight(value: number, max: number): number {
  if (max <= 0) {
    return value > 0 ? 100 : 8;
  }
  return Math.max(8, Math.round((value / max) * 100));
}

export function bomCostSimulatorInsightText(
  i18n: I18nService,
  insight: BomCostSimulatorInsightDto,
): string {
  return i18n.translate(insight.messageKey, insight.params);
}

export function bomCostSimulatorInsightClass(kind: BomCostSimulatorInsightDto['kind']): string {
  switch (kind) {
    case 1:
      return 'mbcs-insight mbcs-insight--danger';
    case 2:
      return 'mbcs-insight mbcs-insight--info';
    default:
      return 'mbcs-insight mbcs-insight--warn';
  }
}

export function bomCostSimulatorExportCsv(result: BomCostSimulatorResultDto, i18n: I18nService): void {
  const headers = [
    i18n.translate('manufacturingBomCostSimulator.colComponent'),
    i18n.translate('manufacturingBomCostSimulator.colQty'),
    i18n.translate('manufacturingBomCostSimulator.colUnitCost'),
    i18n.translate('manufacturingBomCostSimulator.colExtendedCost'),
    i18n.translate('manufacturingBomCostSimulator.colInventory'),
  ];
  const rows = result.lines
    .filter((line) => !line.isByProduct)
    .map((line) => [
      bomCostSimulatorLocalizedName(i18n, line.componentProductNameAr, line.componentProductNameEn),
      String(line.qty),
      String(line.unitCost),
      String(line.extendedCost),
      line.availableQty === null ? '' : String(line.availableQty),
    ]);
  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `bom-cost-simulator-${result.productCode || result.bomPublicId}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function bomCostSimulatorBomLabel(
  i18n: I18nService,
  productNameAr: string,
  productNameEn: string,
  productCode: string,
  version: number,
): string {
  const name = bomCostSimulatorLocalizedName(i18n, productNameAr, productNameEn);
  return `${name} (${productCode} v${version})`;
}

export function bomCostSimulatorOperationsTotal(result: BomCostSimulatorResultDto): number {
  return result.totalLaborCost + result.totalOverheadCost;
}

export function bomCostSimulatorSuggestedSalePrice(result: BomCostSimulatorResultDto): number | null {
  if (result.salePrice > 0) {
    return result.salePrice;
  }
  if (
    result.theoreticalProfitMarginPercent !== null &&
    result.theoreticalProfitMarginPercent > 0 &&
    result.theoreticalProfitMarginPercent < 100
  ) {
    return result.totalCost / (1 - result.theoreticalProfitMarginPercent / 100);
  }
  return null;
}
