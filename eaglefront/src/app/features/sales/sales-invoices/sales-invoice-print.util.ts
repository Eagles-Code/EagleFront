import type { I18nService } from '../../../core/i18n/i18n.service';
import type { LocaleId } from '../../../core/i18n/locale.util';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import type { SalesInvoiceDetailDto } from '../../../core/sales/sales-invoice.model';
import {
  displayStatusLabelKey,
  formatSalesInvoiceDate,
  inferSettlementTerms,
  settlementTermsLabelKey,
} from './sales-invoice.util';

export function buildSalesInvoicePrintDocument(
  detail: SalesInvoiceDetailDto,
  i18n: I18nService,
): PrintDocumentRequest {
  const lang = i18n.lang() as LocaleId;
  const branchName = lang === 'en' ? detail.branchNameEn : detail.branchNameAr;
  const warehouseName = lang === 'en' ? detail.warehouseNameEn : detail.warehouseNameAr;
  const customerName = (lang === 'en' ? detail.customerNameEn : detail.customerNameAr) || '—';
  const settlementTerms = inferSettlementTerms(detail);

  const filters: { label: string; value: string }[] = [
    { label: i18n.translate('salesInvoiceForm.branch'), value: branchName },
    { label: i18n.translate('salesInvoiceForm.warehouse'), value: warehouseName },
    {
      label: i18n.translate('salesInvoiceForm.invoiceDate'),
      value: formatSalesInvoiceDate(detail.invoiceDate, lang),
    },
    {
      label: i18n.translate('salesInvoiceForm.dueDate'),
      value: formatSalesInvoiceDate(detail.dueDate, lang),
    },
    { label: i18n.translate('salesInvoiceForm.customer'), value: customerName },
    {
      label: i18n.translate('salesInvoiceForm.settlementTerms'),
      value: i18n.translate(settlementTermsLabelKey(settlementTerms)),
    },
    { label: i18n.translate('salesInvoiceForm.currency'), value: detail.currencyCode },
    {
      label: i18n.translate('salesInvoiceManagement.colStatus'),
      value: i18n.translate(displayStatusLabelKey(detail)),
    },
  ];

  if (detail.isDelivery) {
    filters.push({
      label: i18n.translate('salesInvoiceForm.delivery'),
      value: i18n.translate('salesInvoiceForm.deliveryYes'),
    });
  }

  const hasBatchLines = detail.lines.some((l) => l.batchNo?.trim() || l.batchPublicId);
  const hasSerialLines = detail.lines.some((l) => l.serialNumbers?.length);

  const columns = [
    { key: 'product', header: i18n.translate('salesInvoiceForm.colProduct'), order: 0, visible: true },
    { key: 'unit', header: i18n.translate('salesInvoiceForm.colUnit'), order: 1, visible: true },
    { key: 'qty', header: i18n.translate('salesInvoiceForm.colQty'), order: 2, visible: true, align: 'end' as const },
    {
      key: 'unitPrice',
      header: i18n.translate('salesInvoiceForm.colUnitPrice'),
      order: 3,
      visible: true,
      align: 'end' as const,
    },
    {
      key: 'discount',
      header: i18n.translate('salesInvoiceForm.colDiscount'),
      order: 4,
      visible: true,
      align: 'end' as const,
    },
    { key: 'tax', header: i18n.translate('salesInvoiceForm.colTax'), order: 5, visible: true, align: 'end' as const },
    { key: 'net', header: i18n.translate('salesInvoiceForm.colNet'), order: 6, visible: true, align: 'end' as const },
  ];

  let nextOrder = 7;
  if (hasSerialLines) {
    columns.push({
      key: 'serialNo',
      header: i18n.translate('salesInvoiceForm.colSerialNo'),
      order: nextOrder,
      visible: true,
    });
    nextOrder += 1;
  }
  if (hasBatchLines) {
    columns.push({
      key: 'batchNo',
      header: i18n.translate('salesInvoiceForm.colBatchNo'),
      order: nextOrder,
      visible: true,
    });
  }

  return mapTabularReportToDocument({
    title: i18n.translate('salesInvoiceDetail.pageTitle'),
    subtitle: `#${detail.documentNo}`,
    filters,
    columns,
    rows: detail.lines.map((line) => {
      const cells = [
        `${lang === 'en' ? line.productNameEn : line.productNameAr} (${line.productCode})`,
        lang === 'en' ? line.unitNameEn : line.unitNameAr,
        String(line.qty),
        line.unitPrice.toFixed(2),
        line.discountAmount.toFixed(2),
        line.taxAmount.toFixed(2),
        line.netLineTotal.toFixed(2),
      ];
      if (hasSerialLines) {
        cells.push(line.serialNumbers?.join(', ') || '—');
      }
      if (hasBatchLines) {
        cells.push(line.batchNo?.trim() || '—');
      }
      return { cells };
    }),
    totals: [
      {
        label: i18n.translate('salesInvoiceForm.subTotal'),
        value: `${detail.subTotal.toFixed(2)} ${detail.currencyCode}`,
      },
      {
        label: i18n.translate('salesInvoiceForm.discount'),
        value: `${detail.discountAmount.toFixed(2)} ${detail.currencyCode}`,
      },
      {
        label: i18n.translate('salesInvoiceForm.tax'),
        value: `${detail.taxAmount.toFixed(2)} ${detail.currencyCode}`,
      },
      ...(detail.extraAmount > 0
        ? [
            {
              label: i18n.translate('salesInvoiceForm.deliveryFee'),
              value: `${detail.extraAmount.toFixed(2)} ${detail.currencyCode}`,
            },
          ]
        : []),
      {
        label: i18n.translate('salesInvoiceForm.netTotal'),
        value: `${detail.netTotal.toFixed(2)} ${detail.currencyCode}`,
      },
      {
        label: i18n.translate('salesInvoiceForm.paidAmount'),
        value: `${detail.paidAmount.toFixed(2)} ${detail.currencyCode}`,
      },
      {
        label: i18n.translate('salesInvoiceForm.remainingAmount'),
        value: `${detail.remainingAmount.toFixed(2)} ${detail.currencyCode}`,
      },
    ],
    locale: lang,
    documentKind: 'sales-invoice',
  });
}
