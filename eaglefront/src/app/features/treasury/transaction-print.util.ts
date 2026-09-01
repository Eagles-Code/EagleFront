import type { I18nService } from '../../core/i18n/i18n.service';
import type { LocaleId } from '../../core/i18n/locale.util';
import {
  formatPrintTotalAmount,
  type PrintMoneyOptions,
} from '../../core/currency/money-format.util';
import type { TransactionDetailDto } from '../../core/models/transaction.model';
import { mapTabularReportToDocument } from '../../core/print-export/mappers/tabular-report.mapper';
import type { PrintDocumentRequest } from '../../core/print-export/models/print-document.model';
import { formatTransactionDate, paymentMethodLabelKey, transactionTypeLabelKey } from './transaction.util';

export function buildTransactionPrintDocument(
  detail: TransactionDetailDto,
  i18n: I18nService,
  parties?: { fromParty: string; toParty: string },
  moneyOptions?: PrintMoneyOptions,
): PrintDocumentRequest {
  const lang = i18n.lang() as LocaleId;
  const fmtTotal = (value: number) => formatPrintTotalAmount(value, detail.currencyCode, lang, moneyOptions);
  const amountLabel = fmtTotal(detail.amount);

  const rows: { cells: [string, string] }[] = [
    { cells: [i18n.translate('addEditTransaction.amount'), amountLabel] },
    {
      cells: [
        i18n.translate('addEditTransaction.exchangeRate'),
        detail.exchangeRate === 1 ? '1' : String(detail.exchangeRate),
      ],
    },
  ];

  if (parties) {
    rows.push(
      { cells: [i18n.translate('addEditTransaction.printPartyFrom'), parties.fromParty] },
      { cells: [i18n.translate('addEditTransaction.printPartyTo'), parties.toParty] },
    );
  }

  rows.push({
    cells: [i18n.translate('addEditTransaction.notes'), detail.notes?.trim() || '—'],
  });

  return mapTabularReportToDocument({
    title: i18n.translate('addEditTransaction.printTitle'),
    subtitle: detail.documentNo ? `#${detail.documentNo}` : null,
    filters: [
      {
        label: i18n.translate('addEditTransaction.date'),
        value: formatTransactionDate(detail.transactionDate, lang),
      },
      {
        label: i18n.translate('transactionPost.type'),
        value: i18n.translate(transactionTypeLabelKey(detail.transactionType)),
      },
      {
        label: i18n.translate('transactionPost.method'),
        value: i18n.translate(paymentMethodLabelKey(detail.paymentMethodType)),
      },
      { label: i18n.translate('addEditTransaction.currency'), value: detail.currencyCode },
    ],
    columns: [
      { key: 'field', header: i18n.translate('addEditTransaction.printColField'), order: 0, visible: true },
      { key: 'value', header: i18n.translate('addEditTransaction.printColValue'), order: 1, visible: true },
    ],
    rows,
    totals: [{ label: i18n.translate('addEditTransaction.amount'), value: amountLabel }],
    locale: lang,
    documentKind: 'treasury-transaction',
  });
}
