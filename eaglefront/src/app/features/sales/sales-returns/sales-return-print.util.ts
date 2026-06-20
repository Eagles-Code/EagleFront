import type { I18nService } from '../../../core/i18n/i18n.service';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import type { SalesReturnPrintDto } from '../../../core/sales/sales-return.model';
import { formatSalesReturnDate, reasonLabel } from './sales-return.util';

export function buildSalesReturnPrintDocument(
  printDto: SalesReturnPrintDto,
  i18n: I18nService,
): PrintDocumentRequest {
  const lang = i18n.lang();
  const branchName = lang === 'en' ? printDto.branchNameEn : printDto.branchNameAr;
  const warehouseName = lang === 'en' ? printDto.warehouseNameEn : printDto.warehouseNameAr;
  const customerName =
    (lang === 'en' ? printDto.customerNameEn : printDto.customerNameAr) || '—';
  const reason = reasonLabel(printDto, lang);

  const filters: { label: string; value: string }[] = [
    { label: i18n.translate('salesReturnDetail.customer'), value: customerName },
    {
      label: i18n.translate('salesReturnDetail.returnDate'),
      value: formatSalesReturnDate(printDto.returnDate, lang),
    },
    { label: i18n.translate('salesReturnDetail.originalInvoice'), value: printDto.originalInvoiceDocumentNo ?? '—' },
    { label: i18n.translate('salesReturnDetail.branch'), value: branchName ?? '—' },
    { label: i18n.translate('salesReturnDetail.warehouse'), value: warehouseName ?? '—' },
    { label: i18n.translate('salesReturnDetail.reason'), value: reason },
    { label: i18n.translate('salesReturnDetail.currency'), value: printDto.currencyCode ?? '—' },
  ];

  return {
    ...mapTabularReportToDocument({
      title: i18n.translate('salesReturnDetail.printTitle'),
      subtitle: `#${printDto.documentNo}`,
      filters,
      columns: [
        { key: 'product', header: i18n.translate('salesReturnForm.colProduct'), order: 0, visible: true },
        { key: 'unit', header: i18n.translate('salesReturnForm.colUnit'), order: 1, visible: true },
        { key: 'qty', header: i18n.translate('salesReturnForm.colReturnQty'), order: 2, visible: true, align: 'end' },
        { key: 'unitPrice', header: i18n.translate('salesReturnForm.colUnitPrice'), order: 3, visible: true, align: 'end' },
        { key: 'discount', header: i18n.translate('salesReturnForm.colDiscount'), order: 4, visible: true, align: 'end' },
        { key: 'tax', header: i18n.translate('salesReturnForm.colTax'), order: 5, visible: true, align: 'end' },
        { key: 'net', header: i18n.translate('salesReturnForm.colNet'), order: 6, visible: true, align: 'end' },
      ],
      rows: printDto.lines.map((line) => ({
        cells: [
          lang === 'en' ? line.productNameEn : line.productNameAr,
          lang === 'en' ? line.unitNameEn ?? '' : line.unitNameAr ?? '',
          String(line.qty),
          String(line.unitPrice),
          String(line.discountAmount),
          String(line.taxAmount),
          String(line.netLineTotal),
        ],
      })),
      locale: lang,
      documentKind: 'sales-return',
    }),
    totals: [
      { label: i18n.translate('salesReturnForm.subTotal'), value: String(printDto.subTotal) },
      { label: i18n.translate('salesReturnForm.discount'), value: String(printDto.discountAmount) },
      { label: i18n.translate('salesReturnForm.tax'), value: String(printDto.taxAmount) },
      { label: i18n.translate('salesReturnForm.netTotal'), value: String(printDto.netTotal) },
      { label: i18n.translate('salesReturnForm.refundTotal'), value: String(printDto.refundAmount), emphasize: true },
    ],
  };
}
