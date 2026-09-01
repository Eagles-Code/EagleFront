import type { I18nService } from '../../../core/i18n/i18n.service';
import type { LocaleId } from '../../../core/i18n/locale.util';
import {
  formatPrintCellAmount,
  formatPrintTotalAmount,
  type PrintMoneyOptions,
} from '../../../core/currency/money-format.util';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import type { PurchaseRequestDetailDto } from '../../../core/purchases/purchase-request.model';
import {
  formatPurchaseRequestDate,
  purchaseRequestStatusLabelKey,
} from './purchase-request.util';

export function buildPurchaseRequestPrintDocument(
  detail: PurchaseRequestDetailDto,
  i18n: I18nService,
  moneyOptions?: PrintMoneyOptions,
): PrintDocumentRequest {
  const lang = i18n.lang() as LocaleId;
  const fmtCell = (value: number) => formatPrintCellAmount(value, lang, moneyOptions);
  const fmtTotal = (value: number) => formatPrintTotalAmount(value, detail.currencyCode, lang, moneyOptions);
  const branchName = lang === 'en' ? detail.branchNameEn : detail.branchNameAr;
  const warehouseName = lang === 'en' ? detail.warehouseNameEn : detail.warehouseNameAr;
  const supplierName =
    (lang === 'en' ? detail.supplierNameEn : detail.supplierNameAr) || '—';

  return mapTabularReportToDocument({
    title: i18n.translate('purchaseRequestDetail.pageTitle'),
    subtitle: `#${detail.documentNo}`,
    filters: [
      { label: i18n.translate('purchaseRequestForm.branch'), value: branchName },
      { label: i18n.translate('purchaseRequestForm.warehouse'), value: warehouseName },
      { label: i18n.translate('purchaseRequestForm.requestDate'), value: formatPurchaseRequestDate(detail.requestDate, lang) },
      { label: i18n.translate('purchaseRequestForm.supplier'), value: supplierName },
      { label: i18n.translate('purchaseRequestForm.currency'), value: detail.currencyCode },
      {
        label: i18n.translate('purchaseRequestManagement.colStatus'),
        value: i18n.translate(purchaseRequestStatusLabelKey(detail.status)),
      },
    ],
    columns: [
      { key: 'product', header: i18n.translate('purchaseRequestForm.colProduct'), order: 0, visible: true },
      { key: 'unit', header: i18n.translate('purchaseRequestForm.colUnit'), order: 1, visible: true },
      { key: 'qty', header: i18n.translate('purchaseRequestForm.colQty'), order: 2, visible: true, align: 'end' },
      { key: 'unitCost', header: i18n.translate('purchaseRequestForm.colUnitCost'), order: 3, visible: true, align: 'end' },
      { key: 'lineTotal', header: i18n.translate('purchaseRequestForm.colSubtotal'), order: 4, visible: true, align: 'end' },
    ],
    rows: detail.lines.map((line) => ({
      cells: [
        `${lang === 'en' ? line.productNameEn : line.productNameAr} (${line.productCode})`,
        lang === 'en' ? line.unitNameEn : line.unitNameAr,
        String(line.qty),
        fmtCell(line.unitCost),
        fmtCell(line.netLineTotal),
      ],
    })),
    totals: [
      { label: i18n.translate('purchaseRequestForm.subTotal'), value: fmtTotal(detail.subTotal) },
      { label: i18n.translate('purchaseRequestForm.tax'), value: fmtTotal(detail.taxAmount) },
      { label: i18n.translate('purchaseRequestForm.netTotal'), value: fmtTotal(detail.netTotal) },
    ],
    locale: lang,
    documentKind: 'purchase-request',
  });
}
