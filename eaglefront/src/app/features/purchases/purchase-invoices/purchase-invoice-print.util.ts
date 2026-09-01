import type { I18nService } from '../../../core/i18n/i18n.service';
import type { LocaleId } from '../../../core/i18n/locale.util';
import {
  formatPrintCellAmount,
  formatPrintTotalAmount,
  type PrintMoneyOptions,
} from '../../../core/currency/money-format.util';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import type { PurchaseInvoiceDetailDto } from '../../../core/purchases/purchase-invoice.model';
import {
  displayStatusLabelKey,
  formatPurchaseInvoiceDate,
  settlementTermsLabelKey,
} from './purchase-invoice.util';

export function buildPurchaseInvoicePrintDocument(
  detail: PurchaseInvoiceDetailDto,
  i18n: I18nService,
  moneyOptions?: PrintMoneyOptions,
): PrintDocumentRequest {
  const lang = i18n.lang() as LocaleId;
  const fmtCell = (value: number) => formatPrintCellAmount(value, lang, moneyOptions);
  const fmtTotal = (value: number) => formatPrintTotalAmount(value, detail.currencyCode, lang, moneyOptions);
  const branchName = lang === 'en' ? detail.branchNameEn : detail.branchNameAr;
  const warehouseName = lang === 'en' ? detail.warehouseNameEn : detail.warehouseNameAr;
  const supplierName = (lang === 'en' ? detail.supplierNameEn : detail.supplierNameAr) || '—';

  const filters: { label: string; value: string }[] = [
    { label: i18n.translate('purchaseInvoiceForm.branch'), value: branchName },
    { label: i18n.translate('purchaseInvoiceForm.warehouse'), value: warehouseName },
    {
      label: i18n.translate('purchaseInvoiceForm.invoiceDate'),
      value: formatPurchaseInvoiceDate(detail.invoiceDate, lang),
    },
    {
      label: i18n.translate('purchaseInvoiceForm.dueDate'),
      value: formatPurchaseInvoiceDate(detail.dueDate, lang),
    },
    {
      label: i18n.translate('purchaseInvoiceForm.supplierInvoiceNo'),
      value: detail.supplierInvoiceNo?.trim() || '—',
    },
    { label: i18n.translate('purchaseInvoiceForm.supplier'), value: supplierName },
    {
      label: i18n.translate('purchaseInvoiceForm.settlementTerms'),
      value: i18n.translate(settlementTermsLabelKey(detail.settlementTerms)),
    },
    { label: i18n.translate('purchaseInvoiceForm.currency'), value: detail.currencyCode },
    {
      label: i18n.translate('purchaseInvoiceManagement.colStatus'),
      value: i18n.translate(displayStatusLabelKey(detail)),
    },
  ];

  const hasBatchLines = detail.lines.some(
    (l) => l.batchNo?.trim() || l.productionDate || l.expiryDate,
  );
  const hasSerialLines = detail.lines.some((l) => l.serialNo?.trim());

  const columns = [
    { key: 'product', header: i18n.translate('purchaseInvoiceForm.colProduct'), order: 0, visible: true },
    { key: 'unit', header: i18n.translate('purchaseInvoiceForm.colUnit'), order: 1, visible: true },
    { key: 'qty', header: i18n.translate('purchaseInvoiceForm.colQty'), order: 2, visible: true, align: 'end' as const },
    {
      key: 'unitCost',
      header: i18n.translate('purchaseInvoiceForm.colUnitCost'),
      order: 3,
      visible: true,
      align: 'end' as const,
    },
    {
      key: 'discount',
      header: i18n.translate('purchaseInvoiceForm.colDiscount'),
      order: 4,
      visible: true,
      align: 'end' as const,
    },
    { key: 'tax', header: i18n.translate('purchaseInvoiceForm.colTax'), order: 5, visible: true, align: 'end' as const },
    { key: 'net', header: i18n.translate('purchaseInvoiceForm.colNet'), order: 6, visible: true, align: 'end' as const },
  ];

  let nextOrder = 7;
  if (hasSerialLines) {
    columns.push({
      key: 'serialNo',
      header: i18n.translate('purchaseInvoiceForm.colSerialNo'),
      order: nextOrder,
      visible: true,
    });
    nextOrder += 1;
  }

  if (hasBatchLines) {
    columns.push(
      {
        key: 'batchNo',
        header: i18n.translate('purchaseInvoiceForm.colBatchNo'),
        order: nextOrder,
        visible: true,
      },
      {
        key: 'productionDate',
        header: i18n.translate('purchaseInvoiceForm.colProductionDate'),
        order: nextOrder + 1,
        visible: true,
      },
      {
        key: 'expiryDate',
        header: i18n.translate('purchaseInvoiceForm.colExpiryDate'),
        order: nextOrder + 2,
        visible: true,
      },
    );
  }

  return mapTabularReportToDocument({
    title: i18n.translate('purchaseInvoiceDetail.pageTitle'),
    subtitle: `#${detail.documentNo}`,
    filters,
    columns,
    rows: detail.lines.map((line) => {
      const cells = [
        `${lang === 'en' ? line.productNameEn : line.productNameAr} (${line.productCode})`,
        lang === 'en' ? line.unitNameEn : line.unitNameAr,
        String(line.qty),
        fmtCell(line.unitCost),
        fmtCell(line.discountAmount),
        fmtCell(line.taxAmount),
        fmtCell(line.netLineTotal),
      ];
      if (hasSerialLines) {
        cells.push(line.serialNo?.trim() || '—');
      }
      if (hasBatchLines) {
        cells.push(
          line.batchNo?.trim() || '—',
          formatPurchaseInvoiceDate(line.productionDate, lang),
          formatPurchaseInvoiceDate(line.expiryDate, lang),
        );
      }
      return { cells };
    }),
    totals: [
      {
        label: i18n.translate('purchaseInvoiceForm.subTotal'),
        value: fmtTotal(detail.subTotal),
      },
      {
        label: i18n.translate('purchaseInvoiceForm.discount'),
        value: fmtTotal(detail.discountAmount),
      },
      {
        label: i18n.translate('purchaseInvoiceForm.tax'),
        value: fmtTotal(detail.taxAmount),
      },
      {
        label: i18n.translate('purchaseInvoiceForm.netTotal'),
        value: fmtTotal(detail.netTotal),
      },
      {
        label: i18n.translate('purchaseInvoiceForm.paidAmount'),
        value: fmtTotal(detail.paidAmount),
      },
      {
        label: i18n.translate('purchaseInvoiceForm.remainingAmount'),
        value: fmtTotal(detail.remainingAmount),
      },
    ],
    locale: lang,
    documentKind: 'purchase-invoice',
  });
}
