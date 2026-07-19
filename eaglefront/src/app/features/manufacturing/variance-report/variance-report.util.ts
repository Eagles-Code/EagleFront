import type { I18nService } from '../../../core/i18n/i18n.service';
import {
  ProductionVarianceReasonKind,
  type ProductionVariancePeriodPreset,
  type ProductionVarianceReportRowDto,
  type ProductionVarianceWeeklyTrendPointDto,
} from '../../../core/manufacturing/production-variance-report.model';
import {
  productionCostTrendBarHeight,
  productionCostTrendMaxAmount,
} from '../production-order-cost.util';

function formatDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function productionVariancePeriodRange(
  preset: ProductionVariancePeriodPreset,
  ref = new Date(),
): { fromDate: string; toDate: string } {
  const to = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());

  switch (preset) {
    case 'lastMonth': {
      const from = new Date(to.getFullYear(), to.getMonth() - 1, 1);
      const lastDay = new Date(to.getFullYear(), to.getMonth(), 0);
      return { fromDate: formatDateOnly(from), toDate: formatDateOnly(lastDay) };
    }
    case 'currentYear': {
      const from = new Date(to.getFullYear(), 0, 1);
      return { fromDate: formatDateOnly(from), toDate: formatDateOnly(to) };
    }
    case 'last90Days': {
      const from = new Date(to);
      from.setDate(from.getDate() - 89);
      return { fromDate: formatDateOnly(from), toDate: formatDateOnly(to) };
    }
    case 'currentQuarter':
    default: {
      const quarterStartMonth = Math.floor(to.getMonth() / 3) * 3;
      const from = new Date(to.getFullYear(), quarterStartMonth, 1);
      return { fromDate: formatDateOnly(from), toDate: formatDateOnly(to) };
    }
  }
}

export function productionVarianceLocalizedName(
  i18n: I18nService,
  nameAr: string,
  nameEn: string,
): string {
  const primary = i18n.lang() === 'en' ? nameEn : nameAr;
  const fallback = i18n.lang() === 'en' ? nameAr : nameEn;
  return primary?.trim() || fallback?.trim() || '—';
}

export function productionVarianceReasonLabelKey(kind: number): string {
  switch (kind) {
    case ProductionVarianceReasonKind.Labor:
      return 'manufacturingVarianceReport.reasonLabor';
    case ProductionVarianceReasonKind.Overhead:
      return 'manufacturingVarianceReport.reasonOverhead';
    case ProductionVarianceReasonKind.Other:
      return 'manufacturingVarianceReport.reasonOther';
    default:
      return 'manufacturingVarianceReport.reasonMaterial';
  }
}

export function productionVarianceReasonBarClass(kind: number): string {
  switch (kind) {
    case ProductionVarianceReasonKind.Labor:
      return 'pvr-reason__bar pvr-reason__bar--labor';
    case ProductionVarianceReasonKind.Overhead:
      return 'pvr-reason__bar pvr-reason__bar--overhead';
    case ProductionVarianceReasonKind.Other:
      return 'pvr-reason__bar pvr-reason__bar--other';
    default:
      return 'pvr-reason__bar pvr-reason__bar--material';
  }
}

export function productionVarianceTrendChartMax(
  points: ProductionVarianceWeeklyTrendPointDto[],
): number {
  return productionCostTrendMaxAmount(
    points.map((point) => ({
      plannedAmount: point.plannedAmount,
      actualAmount: point.actualAmount,
    })),
  );
}

export function productionVarianceTrendBarHeight(value: number, max: number): number {
  return productionCostTrendBarHeight(value, max);
}

export function productionVariancePercentBadgeClass(variancePercent: number): string {
  if (variancePercent > 0) {
    return 'pvr-badge pvr-badge--over';
  }
  if (variancePercent < 0) {
    return 'pvr-badge pvr-badge--under';
  }
  return 'pvr-badge pvr-badge--neutral';
}

export function productionVariancePercentArrow(variancePercent: number): string {
  if (variancePercent > 0) {
    return '↗';
  }
  if (variancePercent < 0) {
    return '↘';
  }
  return '=';
}

export function productionVarianceExportCsv(
  rows: ProductionVarianceReportRowDto[],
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

  const lines = [headers.map(escape).join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.documentNo,
        productionVarianceLocalizedName(i18n, row.productNameAr, row.productNameEn),
        row.totalPlanned,
        row.totalActual,
        row.varianceAmount,
        row.variancePercent,
      ]
        .map(escape)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\n')}`;
}

export function productionVarianceDownloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function productionVarianceInsightKey(fullKey: string): string {
  if (!fullKey) {
    return 'manufacturingProductionOrderDetail.costsInsightMaterialVariance';
  }
  if (fullKey.startsWith('manufacturingProductionOrderDetail.')) {
    return fullKey;
  }
  return `manufacturingProductionOrderDetail.${fullKey}`;
}

export function productionVarianceFilterTableRows(
  rows: ProductionVarianceReportRowDto[],
  tableSearch: string,
  i18n: I18nService,
): ProductionVarianceReportRowDto[] {
  const term = tableSearch.trim().toLowerCase();
  if (!term) {
    return rows;
  }

  return rows.filter((row) => {
    const product = productionVarianceLocalizedName(i18n, row.productNameAr, row.productNameEn).toLowerCase();
    return (
      row.documentNo.toLowerCase().includes(term) ||
      row.productCode.toLowerCase().includes(term) ||
      product.includes(term)
    );
  });
}
