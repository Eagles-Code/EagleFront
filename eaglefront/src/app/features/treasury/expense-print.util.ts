import type { I18nService } from '../../core/i18n/i18n.service';
import type { LocaleId } from '../../core/i18n/locale.util';
import {
  formatPrintTotalAmount,
  type PrintMoneyOptions,
} from '../../core/currency/money-format.util';
import type { ExpenseDetailDto } from '../../core/models/expense.model';
import { mapTabularReportToDocument } from '../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../core/print-export/models/print-document.model';
import { displayExpenseStatusLabelKey, formatExpenseDate } from './expense.util';

export function buildExpensePrintDocument(
  detail: ExpenseDetailDto,
  i18n: I18nService,
  moneyOptions?: PrintMoneyOptions,
): PrintDocumentRequest {
  const lang = i18n.lang() as LocaleId;
  const fmtTotal = (value: number) => formatPrintTotalAmount(value, detail.currencyCode, lang, moneyOptions);
  const branchName = lang === 'en' ? detail.branchNameEn : detail.branchNameAr;
  const categoryName = lang === 'en' ? detail.expenseCategoryNameEn : detail.expenseCategoryNameAr;
  const amountLabel = fmtTotal(detail.amount);

  return mapTabularReportToDocument({
    title: i18n.translate('expenseForm.printTitle'),
    subtitle: detail.documentNo ? `#${detail.documentNo}` : null,
    filters: [
      { label: i18n.translate('expenseForm.branch'), value: branchName },
      { label: i18n.translate('expenseForm.category'), value: categoryName },
      { label: i18n.translate('expenseForm.currency'), value: detail.currencyCode },
      {
        label: i18n.translate('expenseManagement.colStatus'),
        value: i18n.translate(displayExpenseStatusLabelKey(detail.status)),
      },
      { label: i18n.translate('expenseForm.createdAt'), value: formatExpenseDate(detail.createdAt, lang) },
    ],
    columns: [
      { key: 'field', header: i18n.translate('expenseForm.printColField'), order: 0, visible: true },
      { key: 'value', header: i18n.translate('expenseForm.printColValue'), order: 1, visible: true },
    ],
    rows: [
      {
        cells: [i18n.translate('expenseForm.amount'), amountLabel],
      },
      {
        cells: [
          i18n.translate('expenseForm.exchangeRate'),
          detail.exchangeRate === 1 ? '1' : String(detail.exchangeRate),
        ],
      },
      {
        cells: [i18n.translate('expenseForm.description'), detail.description?.trim() || '—'],
      },
    ],
    totals: [{ label: i18n.translate('expenseForm.summaryTotal'), value: amountLabel }],
    locale: lang,
    documentKind: 'treasury-expense',
  });
}
