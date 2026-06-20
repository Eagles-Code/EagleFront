import type { I18nService } from '../../../core/i18n/i18n.service';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import type { PurchaseReturnPrintDto } from '../../../core/purchases/purchase-return.model';
import { formatPurchaseReturnDate, reasonLabel } from './purchase-return.util';

export function buildPurchaseReturnPrintDocument(
  printDto: PurchaseReturnPrintDto,
  i18n: I18nService,
): PrintDocumentRequest {
  const lang = i18n.lang();
  const branchName = lang === 'en' ? printDto.branchNameEn : printDto.branchNameAr;
  const warehouseName = lang === 'en' ? printDto.warehouseNameEn : printDto.warehouseNameAr;
  const supplierName =
    (lang === 'en' ? printDto.supplierNameEn : printDto.supplierNameAr) || '—';
  const reason = reasonLabel(printDto, lang);

  const filters: { label: string; value: string }[] = [
    { label: i18n.translate('purchaseReturnDetail.supplier'), value: supplierName },
    {
      label: i18n.translate('purchaseReturnDetail.returnDate'),
      value: formatPurchaseReturnDate(printDto.returnDate, lang),
    },
    { label: i18n.translate('purchaseReturnDetail.originalInvoice'), value: printDto.originalInvoiceDocumentNo ?? '—' },
    { label: i18n.translate('purchaseReturnDetail.branch'), value: branchName ?? '—' },
    { label: i18n.translate('purchaseReturnDetail.warehouse'), value: warehouseName ?? '—' },
    { label: i18n.translate('purchaseReturnDetail.reason'), value: reason },
    { label: i18n.translate('purchaseReturnDetail.currency'), value: printDto.currencyCode ?? '—' },
  ];

  return {
    ...mapTabularReportToDocument({
      title: i18n.translate('purchaseReturnDetail.printTitle'),
      subtitle: `#${printDto.documentNo}`,
      filters,
      columns: [
        { key: 'product', header: i18n.translate('purchaseReturnForm.colProduct'), order: 0, visible: true },
        { key: 'unit', header: i18n.translate('purchaseReturnForm.colUnit'), order: 1, visible: true },
        { key: 'qty', header: i18n.translate('purchaseReturnForm.colReturnQty'), order: 2, visible: true, align: 'end' },
        { key: 'unitCost', header: i18n.translate('purchaseReturnForm.colUnitCost'), order: 3, visible: true, align: 'end' },
        { key: 'discount', header: i18n.translate('purchaseReturnForm.colDiscount'), order: 4, visible: true, align: 'end' },
        { key: 'tax', header: i18n.translate('purchaseReturnForm.colTax'), order: 5, visible: true, align: 'end' },
        { key: 'net', header: i18n.translate('purchaseReturnForm.colNet'), order: 6, visible: true, align: 'end' },
      ],
      rows: printDto.lines.map((line) => ({
        cells: [
          lang === 'en' ? line.productNameEn : line.productNameAr,
          lang === 'en' ? line.unitNameEn ?? '' : line.unitNameAr ?? '',
          String(line.qty),
          String(line.unitCost),
          String(line.discountAmount),
          String(line.taxAmount),
          String(line.netLineTotal),
        ],
      })),
      locale: lang,
      documentKind: 'purchase-return',
    }),
    totals: [
      { label: i18n.translate('purchaseReturnForm.subTotal'), value: String(printDto.subTotal) },
      { label: i18n.translate('purchaseReturnForm.discount'), value: String(printDto.discountAmount) },
      { label: i18n.translate('purchaseReturnForm.tax'), value: String(printDto.taxAmount) },
      { label: i18n.translate('purchaseReturnForm.netTotal'), value: String(printDto.netTotal) },
      { label: i18n.translate('purchaseReturnForm.refundTotal'), value: String(printDto.refundAmount), emphasize: true },
    ],
  };
}
