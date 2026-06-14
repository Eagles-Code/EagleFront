import {
  DocumentStatus,
  PaymentStatus,
  PurchaseSettlementTerms,
  type DocumentStatusValue,
  type PaymentStatusValue,
  type PurchaseInvoiceListItemDto,
  type PurchaseSettlementTermsValue,
} from '../../../core/purchases/purchase-invoice.model';
import type { LocaleId } from '../../../core/i18n/locale.util';

export type PurchaseInvoiceStatusFilter =
  | 'all'
  | 'draft'
  | 'paid'
  | 'partiallyPaid'
  | 'unpaid';

export const PURCHASE_INVOICE_STATUS_FILTERS: PurchaseInvoiceStatusFilter[] = [
  'all',
  'paid',
  'partiallyPaid',
  'unpaid',
  'draft',
];

export function purchaseInvoiceStatusFilterKey(filter: PurchaseInvoiceStatusFilter): string {
  return `purchaseInvoiceManagement.filter.${filter}`;
}

export function listQueryFromStatusFilter(filter: PurchaseInvoiceStatusFilter): {
  status: DocumentStatusValue | null;
  paymentStatus: PaymentStatusValue | null;
} {
  switch (filter) {
    case 'draft':
      return { status: DocumentStatus.Draft, paymentStatus: null };
    case 'paid':
      return { status: DocumentStatus.Posted, paymentStatus: PaymentStatus.Paid };
    case 'partiallyPaid':
      return { status: DocumentStatus.Posted, paymentStatus: PaymentStatus.PartiallyPaid };
    case 'unpaid':
      return { status: DocumentStatus.Posted, paymentStatus: PaymentStatus.Unpaid };
    default:
      return { status: null, paymentStatus: null };
  }
}

export function displayStatusLabelKey(row: {
  status: DocumentStatusValue;
  paymentStatus: PaymentStatusValue;
}): string {
  if (row.status === DocumentStatus.Draft) {
    return 'purchaseInvoiceManagement.status.draft';
  }
  return `purchaseInvoiceManagement.paymentStatus.${row.paymentStatus}`;
}

export function displayStatusBadgeClass(row: {
  status: DocumentStatusValue;
  paymentStatus: PaymentStatusValue;
}): string {
  if (row.status === DocumentStatus.Draft) {
    return 'pim-badge--draft';
  }
  switch (row.paymentStatus) {
    case PaymentStatus.Paid:
      return 'pim-badge--paid';
    case PaymentStatus.PartiallyPaid:
      return 'pim-badge--partial';
    case PaymentStatus.Unpaid:
      return 'pim-badge--unpaid';
    default:
      return 'pim-badge--unknown';
  }
}

export function settlementTermsLabelKey(terms: PurchaseSettlementTermsValue): string {
  return terms === PurchaseSettlementTerms.Cash
    ? 'purchaseInvoiceForm.settlementCash'
    : 'purchaseInvoiceForm.settlementCredit';
}

export function canEditPurchaseInvoice(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canPostPurchaseInvoice(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function formatPurchaseInvoiceDate(dateLike: string | null | undefined, lang: LocaleId): string {
  if (!dateLike?.trim()) {
    return '—';
  }
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  return d.toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function formatCompactMoney(value: number, currencyCode: string, lang: LocaleId): string {
  if (!Number.isFinite(value)) {
    return '—';
  }
  if (value >= 1_000_000) {
    const compact = (value / 1_000_000).toFixed(1);
    return lang === 'ar' ? `${compact}M ${currencyCode}` : `${compact}M ${currencyCode}`;
  }
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  return `${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencyCode}`;
}

export {
  calcDocumentTotals,
  calcPurchaseOrderLineAmounts,
  resolveDefaultTaxRate,
  roundMoney,
  type PurchaseOrderDefaultTaxRate,
} from '../purchase-orders/purchase-order.util';
