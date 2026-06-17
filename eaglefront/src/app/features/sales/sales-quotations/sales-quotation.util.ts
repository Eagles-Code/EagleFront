import {
  DocumentStatus,
  SalesQuotationDisplayStatus,
  type DocumentStatusValue,
  type SalesQuotationDisplayStatusValue,
  type SalesQuotationListItemDto,
} from '../../../core/sales/sales-quotation.model';
import { AR_MESSAGES, EN_MESSAGES } from '../../../core/i18n/messages/ui.messages';
import { resolveMessage } from '../../../core/i18n/resolve-message';
import type { LocaleId } from '../../../core/i18n/locale.util';

export interface SalesQuotationDefaultTaxRate {
  publicId: string;
  rate: number;
  nameAr: string;
  nameEn: string;
}

export type QuotationUiDisplayStatus = 'draft' | 'pending' | 'expired' | 'cancelled';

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

/** Line amounts without per-line discount or tax (quotation UI). */
export function calcSimpleQuotationLineAmounts(qty: number, unitPrice: number) {
  return calcQuotationLineAmounts(qty, unitPrice, 0, 0);
}

export function calcQuotationLineAmounts(
  qty: number,
  unitPrice: number,
  discountPercent = 0,
  taxRatePercent = 0,
): {
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
} {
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
): {
  subTotal: number;
  discountAmount: number;
  taxAmount: number;
  netTotal: number;
} {
  const subTotal = roundMoney(lines.reduce((s, l) => s + l.lineTotal, 0));
  const discountAmount = roundMoney(lines.reduce((s, l) => s + l.discountAmount, 0));
  const taxAmount = roundMoney(lines.reduce((s, l) => s + l.taxAmount, 0));
  const netTotal = roundMoney(lines.reduce((s, l) => s + l.netLineTotal, 0));
  return { subTotal, discountAmount, taxAmount, netTotal };
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function validUntilFromDays(quotationDate: string, validityDays: number): string | null {
  if (!quotationDate?.trim() || !Number.isFinite(validityDays) || validityDays <= 0) {
    return null;
  }
  const base = new Date(quotationDate);
  if (Number.isNaN(base.getTime())) {
    return null;
  }
  const end = new Date(base);
  end.setDate(end.getDate() + Math.floor(validityDays));
  return end.toISOString();
}

export function validityDaysFromDates(quotationDate: string, validUntil: string | null | undefined): number {
  if (!quotationDate?.trim() || !validUntil?.trim()) {
    return 15;
  }
  const start = new Date(quotationDate);
  const end = new Date(validUntil);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 15;
  }
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 15;
}

export function quotationUiDisplayStatus(
  status: DocumentStatusValue,
  validUntil: string | null | undefined,
  now = new Date(),
): QuotationUiDisplayStatus {
  if (status === DocumentStatus.Cancelled) {
    return 'cancelled';
  }
  if (status === DocumentStatus.Draft) {
    return 'draft';
  }
  if (validUntil?.trim()) {
    const end = new Date(validUntil);
    if (!Number.isNaN(end.getTime()) && end < now) {
      return 'expired';
    }
  }
  return 'pending';
}

export function quotationDisplayStatusLabelKey(display: QuotationUiDisplayStatus): string {
  return `salesQuotationManagement.displayStatus.${display}`;
}

export function quotationDisplayStatusBadgeClass(display: QuotationUiDisplayStatus): string {
  switch (display) {
    case 'draft':
      return 'sqm-badge--draft';
    case 'pending':
      return 'sqm-badge--pending';
    case 'expired':
      return 'sqm-badge--expired';
    case 'cancelled':
      return 'sqm-badge--cancelled';
    default:
      return 'sqm-badge--unknown';
  }
}

export function customerInitials(nameAr: string, nameEn: string, lang: LocaleId): string {
  const name = (lang === 'ar' ? nameAr : nameEn) || nameAr || nameEn || '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function formatQuotationDate(dateLike: string | null | undefined, lang: LocaleId): string {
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

export function formatQuotationFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const DEFAULT_TERMS_KEY = 'salesQuotationForm.defaultTerms';

export function defaultQuotationTermsAr(): string {
  return String(resolveMessage(AR_MESSAGES, DEFAULT_TERMS_KEY) ?? '');
}

export function defaultQuotationTermsEn(): string {
  return String(resolveMessage(EN_MESSAGES, DEFAULT_TERMS_KEY) ?? '');
}

export function quotationTermsText(
  notesAr: string | null | undefined,
  notesEn: string | null | undefined,
  lang: LocaleId,
): string {
  const ar = notesAr?.trim() ?? '';
  const en = notesEn?.trim() ?? '';
  if (lang === 'en') {
    return en || ar;
  }
  return ar || en;
}

export function canEditSalesQuotation(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canPostSalesQuotation(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canCancelSalesQuotation(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft || status === DocumentStatus.Posted;
}

export const SALES_QUOTATION_DISPLAY_FILTERS: Array<SalesQuotationDisplayStatusValue | 'all'> = [
  'all',
  SalesQuotationDisplayStatus.Pending,
  SalesQuotationDisplayStatus.Expired,
  SalesQuotationDisplayStatus.Draft,
];

export function salesQuotationDisplayFilterKey(
  filter: SalesQuotationDisplayStatusValue | 'all',
): string {
  if (filter === 'all') {
    return 'salesQuotationManagement.filterAll';
  }
  switch (filter) {
    case SalesQuotationDisplayStatus.Pending:
      return 'salesQuotationManagement.filterPending';
    case SalesQuotationDisplayStatus.Expired:
      return 'salesQuotationManagement.filterExpired';
    case SalesQuotationDisplayStatus.Draft:
      return 'salesQuotationManagement.filterDraft';
    default:
      return 'salesQuotationManagement.filterAll';
  }
}

export function rowDisplayStatus(row: SalesQuotationListItemDto): QuotationUiDisplayStatus {
  return quotationUiDisplayStatus(row.status, row.validUntil);
}
