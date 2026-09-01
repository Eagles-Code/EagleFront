import type { I18nService } from '../../../core/i18n/i18n.service';
import type { LocaleId } from '../../../core/i18n/locale.util';
import {
  formatPrintCellAmount,
  formatPrintTotalAmount,
  type PrintMoneyOptions,
} from '../../../core/currency/money-format.util';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import type { PurchaseOrderDetailDto } from '../../../core/purchases/purchase-order.model';
import {
  formatPurchaseOrderDate,
  purchaseOrderStatusLabelKey,
} from './purchase-order.util';

export function buildPurchaseOrderPrintDocument(
  detail: PurchaseOrderDetailDto,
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
    { label: i18n.translate('purchaseOrderForm.branch'), value: branchName },
    { label: i18n.translate('purchaseOrderForm.warehouse'), value: warehouseName },
    {
      label: i18n.translate('purchaseOrderForm.orderDate'),
      value: formatPurchaseOrderDate(detail.orderDate, lang),
    },
    {
      label: i18n.translate('purchaseOrderForm.expectedDeliveryDate'),
      value: formatPurchaseOrderDate(detail.expectedDeliveryDate, lang),
    },
    { label: i18n.translate('purchaseOrderForm.supplier'), value: supplierName },
    { label: i18n.translate('purchaseOrderForm.currency'), value: detail.currencyCode },
    {
      label: i18n.translate('purchaseOrderManagement.colStatus'),
      value: i18n.translate(purchaseOrderStatusLabelKey(detail.status)),
    },
  ];

  if (detail.purchaseRequestDocumentNo) {
    filters.unshift({
      label: i18n.translate('purchaseOrderDetail.purchaseRequest'),
      value: `#${detail.purchaseRequestDocumentNo}`,
    });
  }

  return mapTabularReportToDocument({
    title: i18n.translate('purchaseOrderDetail.pageTitle'),
    subtitle: `#${detail.documentNo}`,
    filters,
    columns: [
      { key: 'product', header: i18n.translate('purchaseOrderForm.colProduct'), order: 0, visible: true },
      { key: 'unit', header: i18n.translate('purchaseOrderForm.colUnit'), order: 1, visible: true },
      { key: 'qty', header: i18n.translate('purchaseOrderForm.colQty'), order: 2, visible: true, align: 'end' },
      {
        key: 'unitCost',
        header: i18n.translate('purchaseOrderForm.colUnitCost'),
        order: 3,
        visible: true,
        align: 'end',
      },
      {
        key: 'discount',
        header: i18n.translate('purchaseOrderForm.colDiscount'),
        order: 4,
        visible: true,
        align: 'end',
      },
      { key: 'tax', header: i18n.translate('purchaseOrderForm.colTax'), order: 5, visible: true, align: 'end' },
      { key: 'net', header: i18n.translate('purchaseOrderForm.colNet'), order: 6, visible: true, align: 'end' },
    ],
    rows: detail.lines.map((line) => ({
      cells: [
        `${lang === 'en' ? line.productNameEn : line.productNameAr} (${line.productCode})`,
        lang === 'en' ? line.unitNameEn : line.unitNameAr,
        String(line.qty),
        fmtCell(line.unitCost),
        fmtCell(line.discountAmount),
        fmtCell(line.taxAmount),
        fmtCell(line.netLineTotal),
      ],
    })),
    totals: [
      {
        label: i18n.translate('purchaseOrderForm.subTotal'),
        value: fmtTotal(detail.subTotal),
      },
      {
        label: i18n.translate('purchaseOrderForm.discount'),
        value: fmtTotal(detail.discountAmount),
      },
      {
        label: i18n.translate('purchaseOrderForm.tax'),
        value: fmtTotal(detail.taxAmount),
      },
      {
        label: i18n.translate('purchaseOrderForm.netTotal'),
        value: fmtTotal(detail.netTotal),
      },
    ],
    locale: lang,
    documentKind: 'purchase-order',
  });
}
