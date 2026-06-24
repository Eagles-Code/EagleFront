import type { ParamMap } from '@angular/router';
import {
  DocumentStatus,
  PaymentStatus,
  SalesSettlementTerms,
  type DocumentStatusValue,
  type PaymentStatusValue,
  type SalesInvoiceListItemDto,
  type SalesInvoiceNavigationQuery,
  type SalesSettlementTermsValue,
} from '../../../core/sales/sales-invoice.model';
import type { LocaleId } from '../../../core/i18n/locale.util';
import {
  calcDocumentTotals as calcQuotationDocumentTotals,
  calcSimpleQuotationLineAmounts,
  roundMoney,
  type SalesQuotationDefaultTaxRate,
} from '../sales-quotations/sales-quotation.util';

export type SalesInvoiceStatusFilter =
  | 'all'
  | 'draft'
  | 'paid'
  | 'partiallyPaid'
  | 'unpaid';

export const SALES_INVOICE_STATUS_FILTERS: SalesInvoiceStatusFilter[] = [
  'all',
  'paid',
  'partiallyPaid',
  'unpaid',
  'draft',
];

export function salesInvoiceStatusFilterKey(filter: SalesInvoiceStatusFilter): string {
  return `salesInvoiceManagement.filter.${filter}`;
}

export function listQueryFromStatusFilter(filter: SalesInvoiceStatusFilter): {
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
    return 'salesInvoiceManagement.status.draft';
  }
  return `salesInvoiceManagement.paymentStatus.${row.paymentStatus}`;
}

export function displayStatusBadgeClass(row: {
  status: DocumentStatusValue;
  paymentStatus: PaymentStatusValue;
}): string {
  if (row.status === DocumentStatus.Draft) {
    return 'sim-badge--draft';
  }
  switch (row.paymentStatus) {
    case PaymentStatus.Paid:
      return 'sim-badge--paid';
    case PaymentStatus.PartiallyPaid:
      return 'sim-badge--partial';
    case PaymentStatus.Unpaid:
      return 'sim-badge--unpaid';
    default:
      return 'sim-badge--unknown';
  }
}

export function settlementTermsLabelKey(terms: SalesSettlementTermsValue): string {
  return terms === SalesSettlementTerms.Cash
    ? 'salesInvoiceForm.settlementCash'
    : 'salesInvoiceForm.settlementCredit';
}

export function inferSettlementTerms(detail: {
  dueDate?: string | null;
  paidAmount: number;
  netTotal: number;
  remainingAmount: number;
}): SalesSettlementTermsValue {
  if (detail.remainingAmount <= 0.0001 && detail.paidAmount >= detail.netTotal - 0.0001) {
    return SalesSettlementTerms.Cash;
  }
  if (detail.dueDate?.trim() || detail.remainingAmount > 0.0001) {
    return SalesSettlementTerms.Credit;
  }
  return SalesSettlementTerms.Cash;
}

export function canEditSalesInvoice(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canPostSalesInvoice(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function formatSalesInvoiceDate(dateLike: string | null | undefined, lang: LocaleId): string {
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
    return `${compact}M ${currencyCode}`;
  }
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  return `${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencyCode}`;
}

export function customerInitials(nameAr: string, nameEn: string, lang: LocaleId): string {
  const name = (lang === 'ar' ? nameAr : nameEn) || nameAr || nameEn || '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function calcSimpleSalesLineAmounts(qty: number, unitPrice: number) {
  return calcSimpleQuotationLineAmounts(qty, unitPrice);
}

export function calcSalesLineAmounts(
  qty: number,
  unitPrice: number,
  discountPercent = 0,
  taxRatePercent = 0,
) {
  const lineTotal = roundMoney(qty * unitPrice);
  const discountAmount =
    discountPercent > 0 ? roundMoney(lineTotal * (discountPercent / 100)) : 0;
  const discounted = roundMoney(Math.max(0, lineTotal - discountAmount));
  const taxAmount =
    taxRatePercent > 0 ? roundMoney(discounted * (taxRatePercent / 100)) : 0;
  const netLineTotal = roundMoney(discounted + taxAmount);
  return { lineTotal, discountAmount, taxAmount, netLineTotal };
}

export function calcDocumentTotals(
  lines: { lineTotal: number; discountAmount: number; taxAmount: number; netLineTotal: number }[],
  extraAmount = 0,
): {
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  extraAmount: number;
  netTotal: number;
} {
  const base = calcQuotationDocumentTotals(lines);
  const extra = roundMoney(extraAmount);
  return {
    ...base,
    extraAmount: extra,
    netTotal: roundMoney(base.netTotal + extra),
  };
}

export { roundMoney };

export function resolveDefaultTaxRate(
  items: { publicId: string; rate: number; nameAr: string; nameEn: string; isDefault: boolean; isActive: boolean }[],
): SalesQuotationDefaultTaxRate | null {
  const active = items.filter((t) => t.isActive);
  const picked = active.find((t) => t.isDefault) ?? active[0] ?? null;
  if (!picked) {
    return null;
  }
  return {
    publicId: picked.publicId,
    rate: picked.rate,
    nameAr: picked.nameAr,
    nameEn: picked.nameEn,
  };
}

export interface SalesInvoicePostPrefs {
  settlementTerms: SalesSettlementTermsValue;
  paymentMethod: number;
  paymentSafePublicId: string | null;
  paymentBankAccountPublicId: string | null;
  paymentElectronicWalletPublicId: string | null;
  paymentReferenceNo: string | null;
  paidAmount: number;
}

const POST_PREFS_KEY = 'eagle:sales-invoice-post-prefs:';

export function saveSalesInvoicePostPrefs(publicId: string, prefs: SalesInvoicePostPrefs): void {
  try {
    sessionStorage.setItem(`${POST_PREFS_KEY}${publicId}`, JSON.stringify(prefs));
  } catch {
    /* ignore quota */
  }
}

export function loadSalesInvoicePostPrefs(publicId: string): SalesInvoicePostPrefs | null {
  try {
    const raw = sessionStorage.getItem(`${POST_PREFS_KEY}${publicId}`);
    if (!raw) return null;
    return JSON.parse(raw) as SalesInvoicePostPrefs;
  } catch {
    return null;
  }
}

export function clearSalesInvoicePostPrefs(publicId: string): void {
  try {
    sessionStorage.removeItem(`${POST_PREFS_KEY}${publicId}`);
  } catch {
    /* ignore */
  }
}

export function salesInvoiceNavigationQueryFromParamMap(params: ParamMap): SalesInvoiceNavigationQuery {
  const statusRaw = params.get('listStatus');
  const paymentRaw = params.get('listPaymentStatus');
  return {
    branchPublicId: params.get('listBranch')?.trim() || null,
    status: statusRaw ? (Number(statusRaw) as DocumentStatusValue) : null,
    paymentStatus: paymentRaw ? (Number(paymentRaw) as PaymentStatusValue) : null,
    fromUtc: params.get('listFrom')?.trim() ? `${params.get('listFrom')!.trim()}T00:00:00Z` : null,
    toUtc: params.get('listTo')?.trim() ? `${params.get('listTo')!.trim()}T23:59:59Z` : null,
  };
}

export function salesInvoiceListContextQueryParams(
  branchId: string,
  fromDate: string,
  toDate: string,
  statusFilter: SalesInvoiceStatusFilter,
): Record<string, string> {
  const filterQuery = listQueryFromStatusFilter(statusFilter);
  const params: Record<string, string> = {};
  if (branchId.trim()) params['listBranch'] = branchId.trim();
  if (fromDate.trim()) params['listFrom'] = fromDate.trim();
  if (toDate.trim()) params['listTo'] = toDate.trim();
  if (filterQuery.status != null) params['listStatus'] = String(filterQuery.status);
  if (filterQuery.paymentStatus != null) params['listPaymentStatus'] = String(filterQuery.paymentStatus);
  return params;
}

export function todayLocalDateIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
