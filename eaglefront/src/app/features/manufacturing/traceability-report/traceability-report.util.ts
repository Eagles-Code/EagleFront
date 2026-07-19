import type { I18nService } from '../../../core/i18n/i18n.service';
import type { InventoryBatchListItemDto } from '../../../core/inventory/inventory-batch.model';
import type { TraceabilityReportRowDto } from '../../../core/manufacturing/traceability-report.model';
import type { ProductionOrderTraceabilityDto } from '../../../core/manufacturing/production-order.model';
import { formatProductionOrderDate } from '../production-order.util';

export function traceabilityReportResolveBatch(
  items: InventoryBatchListItemDto[],
  searchTerm: string,
): InventoryBatchListItemDto | null {
  const term = searchTerm.trim().toLowerCase();
  if (!term || items.length === 0) {
    return null;
  }
  const exact = items.find((item) => item.batchNo.trim().toLowerCase() === term);
  return exact ?? items[0] ?? null;
}

export function traceabilityReportFilterRows(
  rows: TraceabilityReportRowDto[],
  batchPublicId: string,
): TraceabilityReportRowDto[] {
  const id = batchPublicId.trim();
  return rows.filter(
    (row) => row.parentBatchPublicId === id || row.componentBatchPublicId === id,
  );
}

export function traceabilityReportResolveProductionOrderId(
  rows: TraceabilityReportRowDto[],
  batchPublicId: string,
): string | null {
  const filtered = traceabilityReportFilterRows(rows, batchPublicId);
  if (filtered.length === 0) {
    return null;
  }
  const parentMatch = filtered.find((row) => row.parentBatchPublicId === batchPublicId);
  if (parentMatch) {
    return parentMatch.productionOrderPublicId;
  }
  const componentMatch = filtered.find((row) => row.componentBatchPublicId === batchPublicId);
  return componentMatch?.productionOrderPublicId ?? filtered[0]?.productionOrderPublicId ?? null;
}

export function traceabilityReportFormatBatchDate(
  value: string | null,
  lang: 'ar' | 'en',
): string {
  if (!value?.trim()) {
    return '—';
  }
  return formatProductionOrderDate(value, lang);
}

export function traceabilityReportLocalizedName(
  i18n: I18nService,
  nameAr: string,
  nameEn: string,
): string {
  const primary = i18n.lang() === 'en' ? nameEn : nameAr;
  const fallback = i18n.lang() === 'en' ? nameAr : nameEn;
  return primary?.trim() || fallback?.trim() || '—';
}

export function traceabilityReportExportCsv(
  rows: ProductionOrderTraceabilityDto[],
  flatRows: TraceabilityReportRowDto[],
  i18n: I18nService,
  headers: string[],
): string {
  const lines: string[] = [headers.map(csvEscape).join(',')];

  if (rows.length > 0) {
    for (const row of rows) {
      lines.push(
        [
          traceabilityReportLocalizedName(
            i18n,
            row.componentProductNameAr,
            row.componentProductNameEn,
          ),
          row.componentBatchNo,
          row.qty,
          row.sourceWarehouseCode,
          row.usedAt ? traceabilityReportFormatBatchDate(row.usedAt, i18n.lang()) : '—',
        ]
          .map(csvEscape)
          .join(','),
      );
    }
  } else {
    for (const row of flatRows) {
      lines.push(
        [
          row.productionOrderDocumentNo,
          row.parentBatchNo ?? '—',
          row.componentBatchNo,
          row.qty,
        ]
          .map(csvEscape)
          .join(','),
      );
    }
  }

  return lines.join('\n');
}

export function traceabilityReportDownloadCsv(filename: string, csv: string): void {
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function csvEscape(value: unknown): string {
  const text = String(value ?? '');
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}
