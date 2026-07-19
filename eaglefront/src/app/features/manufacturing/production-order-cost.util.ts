import type { I18nService } from '../../core/i18n/i18n.service';
import {
  ProductionCostCategoryKind,
  ProductionCostCategoryStatus,
  type ProductionCostCategoryKindValue,
  type ProductionCostCategoryStatusValue,
  type ProductionOrderCostSubLabelDto,
} from '../../core/manufacturing/production-order.model';

export function formatProductionCostAmount(value: number, i18n: I18nService): string {
  const suffix = i18n.translate('manufacturingProductionOrderDetail.costsCurrencySuffix');
  const formatted = value.toLocaleString(i18n.lang() === 'ar' ? 'ar-EG' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${suffix}`;
}

export function formatProductionCostVarianceAmount(value: number, i18n: I18nService): string {
  const prefix = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${prefix}${formatProductionCostAmount(Math.abs(value), i18n)}`;
}

export function productionCostStatusBadgeClass(status: ProductionCostCategoryStatusValue): string {
  switch (status) {
    case ProductionCostCategoryStatus.OverBudget:
      return 'mpod-costs-pill mpod-costs-pill--danger';
    case ProductionCostCategoryStatus.Caution:
      return 'mpod-costs-pill mpod-costs-pill--caution';
    default:
      return 'mpod-costs-pill mpod-costs-pill--ok';
  }
}

export function productionCostStatusLabelKey(status: ProductionCostCategoryStatusValue): string {
  switch (status) {
    case ProductionCostCategoryStatus.OverBudget:
      return 'manufacturingProductionOrderDetail.costsStatusOverBudget';
    case ProductionCostCategoryStatus.Caution:
      return 'manufacturingProductionOrderDetail.costsStatusCaution';
    default:
      return 'manufacturingProductionOrderDetail.costsStatusOnTrack';
  }
}

export function productionCostCategoryLabelKey(kind: ProductionCostCategoryKindValue): string {
  switch (kind) {
    case ProductionCostCategoryKind.Labor:
      return 'manufacturingProductionOrderDetail.costsCategoryLabor';
    case ProductionCostCategoryKind.Overhead:
      return 'manufacturingProductionOrderDetail.costsCategoryOverhead';
    default:
      return 'manufacturingProductionOrderDetail.costsCategoryMaterials';
  }
}

export function productionCostCategoryIcon(kind: ProductionCostCategoryKindValue): string {
  switch (kind) {
    case ProductionCostCategoryKind.Labor:
      return 'engineering';
    case ProductionCostCategoryKind.Overhead:
      return 'factory';
    default:
      return 'inventory_2';
  }
}

export function productionCostVarianceClass(variance: number): string {
  if (variance > 0) {
    return 'mpod-costs-variance mpod-costs-variance--over';
  }
  if (variance < 0) {
    return 'mpod-costs-variance mpod-costs-variance--under';
  }
  return 'mpod-costs-variance';
}

export function productionCostUtilizationBarWidth(percent: number): number {
  return Math.min(100, Math.max(0, percent));
}

export function productionCostUtilizationClass(percent: number): string {
  if (percent > 105) {
    return 'mpod-costs-util__fill mpod-costs-util__fill--danger';
  }
  if (percent >= 102) {
    return 'mpod-costs-util__fill mpod-costs-util__fill--caution';
  }
  return 'mpod-costs-util__fill mpod-costs-util__fill--ok';
}

export function productionCostSubLabelsText(
  labels: ProductionOrderCostSubLabelDto[],
  lang: string,
): string {
  return labels
    .map((label) => (lang === 'en' ? label.nameEn || label.nameAr : label.nameAr || label.nameEn))
    .filter(Boolean)
    .join(', ');
}

export function productionCostTrendBarHeight(amount: number, max: number): number {
  if (max <= 0) {
    return amount > 0 ? 100 : 8;
  }
  return Math.max(8, Math.round((amount / max) * 100));
}

export function productionCostTrendMaxAmount(
  points: { plannedAmount: number; actualAmount: number }[],
): number {
  return points.reduce(
    (max, point) => Math.max(max, point.plannedAmount, point.actualAmount),
    0,
  );
}

export function productionCostRelativeUpdatedLabel(
  isoDate: string,
  i18n: I18nService,
  now = Date.now(),
): string {
  if (!isoDate) {
    return i18n.translate('manufacturingProductionOrderDetail.costsUpdatedRecently');
  }
  const then = new Date(isoDate).getTime();
  if (Number.isNaN(then)) {
    return i18n.translate('manufacturingProductionOrderDetail.costsUpdatedRecently');
  }
  const hours = Math.max(1, Math.round((now - then) / (1000 * 60 * 60)));
  return i18n.translate('manufacturingProductionOrderDetail.costsUpdatedAgo', { hours });
}

export function productionCostInsightKey(fullKey: string): string {
  if (!fullKey) {
    return 'manufacturingProductionOrderDetail.costsInsightMaterialVariance';
  }
  if (fullKey.startsWith('manufacturingProductionOrderDetail.')) {
    return fullKey;
  }
  return `manufacturingProductionOrderDetail.${fullKey}`;
}
