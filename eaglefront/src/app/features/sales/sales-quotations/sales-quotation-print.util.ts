import type { I18nService } from '../../../core/i18n/i18n.service';
import type { LocaleId } from '../../../core/i18n/locale.util';
import type { ProductsService } from '../../../core/products/products.service';
import {
  formatPrintCellAmount,
  formatPrintTotalAmount,
  type PrintMoneyOptions,
} from '../../../core/currency/money-format.util';
import { mapTabularReportToDocument } from '../../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../../core/print-export/models/print-document.model';
import type { SalesQuotationDetailDto } from '../../../core/sales/sales-quotation.model';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import { productLogoSrc } from '../../products/product.util';
import { formatQuotationDate, quotationTermsText } from './sales-quotation.util';

export interface SalesQuotationPrintContext {
  productLogos?: Record<string, string | null>;
}

export function loadQuotationProductLogos(
  productsApi: ProductsService,
  productIds: string[],
): Observable<Record<string, string | null>> {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (ids.length === 0) {
    return of({});
  }

  return forkJoin(
    ids.map((id) =>
      productsApi.getByPublicId(id).pipe(
        map((p) => ({ id, logoUrl: p.logoUrl })),
        catchError(() => of({ id, logoUrl: null as string | null })),
      ),
    ),
  ).pipe(map((results) => Object.fromEntries(results.map((r) => [r.id, r.logoUrl]))));
}

function lineProductName(
  line: SalesQuotationDetailDto['lines'][number],
  lang: LocaleId,
): string {
  return lang === 'en' ? line.productNameEn : line.productNameAr;
}

export function buildSalesQuotationPrintDocument(
  detail: SalesQuotationDetailDto,
  i18n: I18nService,
  context: SalesQuotationPrintContext = {},
  moneyOptions?: PrintMoneyOptions,
): PrintDocumentRequest {
  const lang = i18n.lang() as LocaleId;
  const fmtCell = (value: number) => formatPrintCellAmount(value, lang, moneyOptions);
  const fmtTotal = (value: number) => formatPrintTotalAmount(value, detail.currencyCode, lang, moneyOptions);
  const branchName = lang === 'en' ? detail.branchNameEn : detail.branchNameAr;
  const warehouseName = lang === 'en' ? detail.warehouseNameEn : detail.warehouseNameAr;
  const customerName = (lang === 'en' ? detail.customerNameEn : detail.customerNameAr) || '—';
  const terms = quotationTermsText(detail.notesAr, detail.notesEn, lang);

  const filters: { label: string; value: string }[] = [
    { label: i18n.translate('salesQuotationForm.customer'), value: customerName },
    {
      label: i18n.translate('salesQuotationForm.quotationDate'),
      value: formatQuotationDate(detail.quotationDate, lang),
    },
    {
      label: i18n.translate('salesQuotationForm.validUntil'),
      value: formatQuotationDate(detail.validUntil, lang),
    },
    { label: i18n.translate('salesQuotationForm.branch'), value: branchName },
    { label: i18n.translate('salesQuotationForm.warehouse'), value: warehouseName },
    { label: i18n.translate('salesQuotationForm.currency'), value: detail.currencyCode },
  ];

  return {
    ...mapTabularReportToDocument({
      title: i18n.translate('salesQuotationDetail.printTitle'),
      subtitle: `#${detail.documentNo}`,
      filters,
      columns: [
        { key: 'rowNo', header: i18n.translate('salesQuotationForm.colRowNo'), order: 0, visible: true, align: 'center', width: 10 },
        {
          key: 'image',
          header: i18n.translate('salesQuotationForm.colImage'),
          order: 1,
          visible: true,
          align: 'center',
          width: 24,
          format: 'image',
        },
        { key: 'product', header: i18n.translate('salesQuotationForm.colProduct'), order: 2, visible: true },
        {
          key: 'unitPrice',
          header: i18n.translate('salesQuotationForm.colUnitPrice'),
          order: 3,
          visible: true,
          align: 'end',
        },
        { key: 'qty', header: i18n.translate('salesQuotationForm.colQty'), order: 4, visible: true, align: 'end' },
        {
          key: 'lineTotal',
          header: i18n.translate('salesQuotationForm.colPrice'),
          order: 5,
          visible: true,
          align: 'end',
        },
      ],
      rows: detail.lines.map((line, index) => {
        const logo = productLogoSrc(context.productLogos?.[line.productPublicId]);
        return {
          cells: [
            String(index + 1).padStart(2, '0'),
            logo ?? '—',
            lineProductName(line, lang),
            fmtCell(line.unitPrice),
            String(line.qty),
            fmtCell(line.netLineTotal),
          ],
        };
      }),
      totals: [
        {
          label: i18n.translate('salesQuotationForm.netTotal'),
          value: fmtTotal(detail.netTotal),
          emphasize: true,
        },
      ],
      locale: lang,
      documentKind: 'sales-quotation',
    }),
    notes: terms || null,
  };
}
