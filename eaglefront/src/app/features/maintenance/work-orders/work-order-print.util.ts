import type { I18nService } from '../../../core/i18n/i18n.service';
import type { LocaleId } from '../../../core/i18n/locale.util';
import {
  formatPrintCellAmount,
  formatPrintTotalAmount,
  type PrintMoneyOptions,
} from '../../../core/currency/money-format.util';
import type { MaintenanceWorkOrderDetailDto } from '../../../core/maintenance/maintenance-work-order.model';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import { formatWorkOrderDate, workOrderStatusLabel } from './work-order.util';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildDeviceInfoRows(
  detail: MaintenanceWorkOrderDetailDto,
  i18n: I18nService,
  lang: LocaleId,
): { label: string; value: string }[] {
  const branchName = lang === 'en' ? detail.branchNameEn : detail.branchNameAr;
  const warehouseName = lang === 'en' ? detail.warehouseNameEn : detail.warehouseNameAr;
  const customerName = lang === 'en' ? detail.customerNameEn : detail.customerNameAr;
  const deviceName = lang === 'en' ? detail.deviceProductNameEn : detail.deviceProductNameAr;
  const notes =
    (lang === 'en' ? detail.notesEn?.trim() : detail.notesAr?.trim()) ||
    detail.notesAr?.trim() ||
    detail.notesEn?.trim() ||
    '';

  const rows: { label: string; value: string }[] = [
    { label: i18n.translate('maintenanceWorkOrderDetail.customer'), value: customerName },
    { label: i18n.translate('maintenanceWorkOrderDetail.device'), value: deviceName },
    { label: i18n.translate('maintenanceWorkOrderDetail.serialNo'), value: detail.serialNo },
    { label: i18n.translate('maintenanceWorkOrderDetail.branch'), value: branchName },
    { label: i18n.translate('maintenanceWorkOrderDetail.warehouse'), value: warehouseName },
    {
      label: i18n.translate('maintenanceWorkOrderDetail.createdAt'),
      value: formatWorkOrderDate(i18n, detail.createdAt),
    },
    { label: i18n.translate('maintenanceWorkOrderDetail.currency'), value: detail.currencyCode },
    {
      label: i18n.translate('maintenanceWorkOrderManagement.colStatus'),
      value: workOrderStatusLabel(i18n, detail.status),
    },
  ];

  if (notes) {
    rows.push({
      label: i18n.translate('maintenanceWorkOrderDetail.notesAr'),
      value: notes,
    });
  }

  return rows;
}

function buildPartsSupplementaryHtml(
  detail: MaintenanceWorkOrderDetailDto,
  i18n: I18nService,
  lang: LocaleId,
  moneyOptions?: PrintMoneyOptions,
): string {
  if (detail.parts.length === 0) {
    return '';
  }

  const fmtCell = (value: number) => formatPrintCellAmount(value, lang, moneyOptions);
  const fmtTotal = (value: number) => formatPrintTotalAmount(value, detail.currencyCode, lang, moneyOptions);

  const sectionTitle = i18n.translate('maintenanceWorkOrderDetail.printSectionParts');
  const hasAnySerial = detail.parts.some((line) => (line.serialNumbers?.length ?? 0) > 0);

  const numericWidth = '15%';
  const headers = hasAnySerial
    ? [
        { label: i18n.translate('maintenanceWorkOrderDetail.colProduct'), width: '32%', numeric: false },
        { label: i18n.translate('maintenanceWorkOrderDetail.partSerialNo'), width: '23%', numeric: false },
        { label: i18n.translate('maintenanceWorkOrderDetail.colQty'), width: numericWidth, numeric: true },
        { label: i18n.translate('maintenanceWorkOrderDetail.colUnitPrice'), width: numericWidth, numeric: true },
        { label: i18n.translate('maintenanceWorkOrderDetail.colLineTotal'), width: numericWidth, numeric: true },
      ]
    : [
        { label: i18n.translate('maintenanceWorkOrderDetail.colProduct'), width: '55%', numeric: false },
        { label: i18n.translate('maintenanceWorkOrderDetail.colQty'), width: numericWidth, numeric: true },
        { label: i18n.translate('maintenanceWorkOrderDetail.colUnitPrice'), width: numericWidth, numeric: true },
        { label: i18n.translate('maintenanceWorkOrderDetail.colLineTotal'), width: numericWidth, numeric: true },
      ];

  const headCells = headers
    .map((h) => `<th style="width:${h.width}">${escapeHtml(h.label)}</th>`)
    .join('');
  const bodyRows = detail.parts
    .map((line, index) => {
      const alt = index % 2 === 1 ? ' class="alt"' : '';
      const cells = hasAnySerial
        ? [
            lang === 'en' ? line.productNameEn : line.productNameAr,
            line.serialNumbers?.join(' · ') || '—',
            String(line.qty),
            fmtCell(line.unitPrice),
            fmtCell(line.lineTotal),
          ]
        : [
            lang === 'en' ? line.productNameEn : line.productNameAr,
            String(line.qty),
            fmtCell(line.unitPrice),
            fmtCell(line.lineTotal),
          ];
      const tds = cells
        .map((value, colIndex) => {
          const align = headers[colIndex].numeric ? 'right' : 'center';
          return `<td style="text-align:${align};vertical-align:middle;word-break:break-word;line-height:1.25">${escapeHtml(value)}</td>`;
        })
        .join('');
      return `<tr${alt}>${tds}</tr>`;
    })
    .join('');

  const subtotalLabel = i18n.translate('maintenanceWorkOrderDetail.partsSubTotal');
  const subtotalValue = fmtTotal(detail.partsSubTotal);

  return `
<div class="print-supplementary-section">
  <div class="print-section-title">${escapeHtml(sectionTitle)}</div>
  <table class="data-table" style="font-size:9pt;table-layout:fixed;width:100%">
    <thead><tr>${headCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
  <div class="totals">
    <div class="total-line"><span class="total-label">${escapeHtml(subtotalLabel)}</span><span class="total-value">${escapeHtml(subtotalValue)}</span></div>
  </div>
</div>`;
}

export function buildMaintenanceWorkOrderPrintDocument(
  detail: MaintenanceWorkOrderDetailDto,
  i18n: I18nService,
  moneyOptions?: PrintMoneyOptions,
): PrintDocumentRequest {
  const lang = i18n.lang() as LocaleId;
  const deviceRows = buildDeviceInfoRows(detail, i18n, lang);

  return {
    ...mapTabularReportToDocument({
      title: i18n.translate('maintenanceWorkOrderDetail.printTitle'),
      subtitle: `#${detail.documentNo}`,
      columns: [
        {
          key: 'label',
          header: i18n.translate('maintenanceWorkOrderDetail.printColField'),
          order: 0,
          visible: true,
          align: 'start',
        },
        {
          key: 'value',
          header: i18n.translate('maintenanceWorkOrderDetail.printColValue'),
          order: 1,
          visible: true,
          align: 'start',
        },
      ],
      rows: deviceRows.map((row) => ({ cells: [row.label, row.value] })),
      locale: lang,
      documentKind: 'maintenance-work-order',
    }),
    supplementaryHtml: buildPartsSupplementaryHtml(detail, i18n, lang, moneyOptions) || null,
  };
}
