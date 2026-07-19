import type { I18nService } from '../../../core/i18n/i18n.service';
import type { MaintenanceWorkOrderTeardownLogDto } from '../../../core/maintenance/maintenance-work-order.model';
import {
  TeardownPartCondition,
  type TeardownPartConditionValue,
} from '../../../core/mro/teardown-order.model';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { formatWorkOrderDate } from '../work-orders/work-order.util';

export const TEARDOWN_PART_CONDITION_OPTIONS = [
  TeardownPartCondition.Sound,
  TeardownPartCondition.SevereWear,
  TeardownPartCondition.TotalDamage,
  TeardownPartCondition.Usable,
  TeardownPartCondition.NeedsMaintenance,
] as const;

export function teardownPartConditionLabel(
  i18n: I18nService,
  condition: TeardownPartConditionValue,
): string {
  return i18n.translate(`maintenanceWorkOrderTeardownLog.condition.${condition}`);
}

export function teardownPartConditionBadgeClass(condition: TeardownPartConditionValue): string {
  switch (condition) {
    case TeardownPartCondition.SevereWear:
    case TeardownPartCondition.TotalDamage:
      return 'mwotl-badge mwotl-badge--danger';
    case TeardownPartCondition.NeedsMaintenance:
      return 'mwotl-badge mwotl-badge--warn';
    case TeardownPartCondition.Usable:
    case TeardownPartCondition.Sound:
      return 'mwotl-badge mwotl-badge--ok';
    default:
      return 'mwotl-badge';
  }
}

export function formatElapsedDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function exportTeardownLogCsv(data: MaintenanceWorkOrderTeardownLogDto, i18n: I18nService): void {
  const headers = [
    i18n.translate('maintenanceWorkOrderTeardownLog.colCode'),
    i18n.translate('maintenanceWorkOrderTeardownLog.colDescription'),
    i18n.translate('maintenanceWorkOrderTeardownLog.colSerial'),
    i18n.translate('maintenanceWorkOrderTeardownLog.colQty'),
    i18n.translate('maintenanceWorkOrderTeardownLog.colCondition'),
    i18n.translate('maintenanceWorkOrderTeardownLog.colAction'),
    i18n.translate('maintenanceWorkOrderTeardownLog.colStorage'),
  ];
  const lang = i18n.lang();
  const rows = data.lines.map((line) => [
    line.productCode,
    lang === 'en' ? line.productNameEn : line.productNameAr,
    line.removedSerialNumber ?? 'N/A',
    String(line.qty),
    line.conditionAtTeardown ? teardownPartConditionLabel(i18n, line.conditionAtTeardown) : '',
    line.actionTakenNotes ?? '',
    line.storageLocationCode ?? '',
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `teardown-log-${data.documentNo}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildMaintenanceWorkOrderTeardownLogPrintDocument(
  data: MaintenanceWorkOrderTeardownLogDto,
  i18n: I18nService,
): PrintDocumentRequest {
  const lang = i18n.lang();
  const deviceName = lang === 'en' ? data.deviceProductNameEn : data.deviceProductNameAr;
  return mapTabularReportToDocument({
    title: i18n.translate('maintenanceWorkOrderTeardownLog.pageTitle'),
    subtitle: `#${data.documentNo} · ${deviceName} · ${data.serialNo}`,
    locale: lang,
    direction: 'rtl',
    summaryCards: [
      {
        label: i18n.translate('maintenanceWorkOrderDetail.createdAt'),
        value: formatWorkOrderDate(i18n, data.createdAt),
      },
      {
        label: i18n.translate('maintenanceWorkOrderTeardownLog.kpiParts'),
        value: String(data.summary.totalLines),
      },
    ],
    columns: [
      { key: 'code', header: i18n.translate('maintenanceWorkOrderTeardownLog.colCode') },
      { key: 'name', header: i18n.translate('maintenanceWorkOrderTeardownLog.colDescription') },
      { key: 'serial', header: i18n.translate('maintenanceWorkOrderTeardownLog.colSerial') },
      { key: 'qty', header: i18n.translate('maintenanceWorkOrderTeardownLog.colQty'), format: 'number' },
      { key: 'condition', header: i18n.translate('maintenanceWorkOrderTeardownLog.colCondition') },
      { key: 'action', header: i18n.translate('maintenanceWorkOrderTeardownLog.colAction') },
      { key: 'storage', header: i18n.translate('maintenanceWorkOrderTeardownLog.colStorage') },
    ],
    rows: data.lines.map((line) => ({
      cells: [
        line.productCode,
        lang === 'en' ? line.productNameEn : line.productNameAr,
        line.removedSerialNumber ?? '—',
        String(line.qty),
        line.conditionAtTeardown
          ? teardownPartConditionLabel(i18n, line.conditionAtTeardown)
          : '—',
        line.actionTakenNotes ?? '—',
        line.storageLocationCode ?? '—',
      ],
    })),
  });
}
