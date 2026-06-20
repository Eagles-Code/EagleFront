import {
  DocumentStatus,
  PurchaseSettlementTerms,
  type DocumentStatusValue,
  type PurchaseSettlementTermsValue,
} from '../../../core/purchases/purchase-invoice.model';
import type { LocaleId } from '../../../core/i18n/locale.util';
import { AR_MESSAGES, EN_MESSAGES } from '../../../core/i18n/messages/ui.messages';
import { resolveMessage } from '../../../core/i18n/resolve-message';
import type {
  PurchaseReturnListItemDto,
  PurchaseReturnReasonBreakdownDto,
} from '../../../core/purchases/purchase-return.model';
import { roundMoney as purchaseRoundMoney } from '../purchase-invoices/purchase-invoice.util';

export type PurchaseReturnStatusFilter = 'all' | 'draft' | 'posted';

export const PURCHASE_RETURN_STATUS_FILTERS: PurchaseReturnStatusFilter[] = ['all', 'draft', 'posted'];

export const PURCHASE_RETURN_REASON_KEYS = [
  'defective',
  'wrongItem',
  'damaged',
  'supplierRequest',
  'expired',
  'other',
] as const;

export type PurchaseReturnReasonKey = (typeof PURCHASE_RETURN_REASON_KEYS)[number];

export function purchaseReturnStatusFilterKey(filter: PurchaseReturnStatusFilter): string {
  return `purchaseReturnManagement.filter.${filter}`;
}

export function listQueryFromReturnStatusFilter(filter: PurchaseReturnStatusFilter): DocumentStatusValue | null {
  switch (filter) {
    case 'draft':
      return DocumentStatus.Draft;
    case 'posted':
      return DocumentStatus.Posted;
    default:
      return null;
  }
}

export function displayReturnStatusLabelKey(status: DocumentStatusValue): string {
  if (status === DocumentStatus.Draft) {
    return 'purchaseReturnManagement.status.draft';
  }
  if (status === DocumentStatus.Posted) {
    return 'purchaseReturnManagement.status.posted';
  }
  return 'purchaseReturnManagement.status.other';
}

export function displayReturnStatusBadgeClass(status: DocumentStatusValue): string {
  if (status === DocumentStatus.Draft) {
    return 'prm-badge--draft';
  }
  if (status === DocumentStatus.Posted) {
    return 'prm-badge--posted';
  }
  return 'prm-badge--unknown';
}

export function canEditPurchaseReturn(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canPostPurchaseReturn(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canDeletePurchaseReturn(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function formatPurchaseReturnDate(dateLike: string | null | undefined, lang: LocaleId): string {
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

export function roundMoney(value: number): number {
  return purchaseRoundMoney(value);
}

export function computePurchaseReturnRefundAmount(
  netTotal: number,
  settlementTerms: PurchaseSettlementTermsValue,
): number {
  return settlementTerms === PurchaseSettlementTerms.Cash ? roundMoney(netTotal) : 0;
}

export function purchaseReturnReasonLabelKey(key: string): string {
  return `purchaseReturnForm.reasons.${key}`;
}

export function resolveReasonBilingual(
  reasonKey: PurchaseReturnReasonKey | string,
  lang: LocaleId,
): { reasonAr: string; reasonEn: string } {
  const ar = resolveMessage(AR_MESSAGES, purchaseReturnReasonLabelKey(reasonKey));
  const en = resolveMessage(EN_MESSAGES, purchaseReturnReasonLabelKey(reasonKey));
  return {
    reasonAr: ar || reasonKey,
    reasonEn: en || reasonKey,
  };
}

export function reasonLabel(
  row: Pick<PurchaseReturnListItemDto, 'reasonAr' | 'reasonEn'>,
  lang: LocaleId,
): string {
  const ar = row.reasonAr?.trim();
  const en = row.reasonEn?.trim();
  if (lang === 'en') return en || ar || '—';
  return ar || en || '—';
}

export function reasonBreakdownLabel(item: PurchaseReturnReasonBreakdownDto, lang: LocaleId): string {
  const preset = item.reasonKey?.trim();
  if (preset && PURCHASE_RETURN_REASON_KEYS.includes(preset as PurchaseReturnReasonKey)) {
    return String(
      resolveMessage(lang === 'ar' ? AR_MESSAGES : EN_MESSAGES, purchaseReturnReasonLabelKey(preset)) ?? preset,
    );
  }
  const ar = item.reasonAr?.trim();
  const en = item.reasonEn?.trim();
  if (lang === 'en') return en || ar || item.reasonKey || '—';
  return ar || en || item.reasonKey || '—';
}

export function supplierInitials(nameAr: string, nameEn: string, lang: LocaleId): string {
  const name = (lang === 'ar' ? nameAr : nameEn) || nameAr || nameEn || '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function resolvePurchaseInvoiceLineReturnable(line: {
  qty: number;
  receivedQty?: number;
  returnedQty?: number;
  returnableQty?: number;
}): { receivedQty: number; returnableQty: number } {
  const receivedQty = line.receivedQty ?? line.qty;
  const returnedQty = line.returnedQty ?? 0;
  const returnableQty =
    line.returnableQty != null ? line.returnableQty : Math.max(0, receivedQty - returnedQty);
  return { receivedQty, returnableQty };
}

export function clampReturnQty(raw: number, returnableQty: number): number {
  const maxQty = Math.max(0, returnableQty);
  return Math.min(Math.max(0, raw), maxQty);
}

export function formatSerialNoLabel(serialNo: string | null | undefined): string | null {
  const value = serialNo?.trim();
  return value || null;
}

export function calcProportionalReturnLineAmounts(
  receivedQty: number,
  returnQty: number,
  source: { lineTotal: number; discountAmount: number; taxAmount: number; netLineTotal: number },
): {
  lineTotal: number;
  discountAmount: number;
  taxAmount: number;
  netLineTotal: number;
} {
  if (returnQty <= 0 || receivedQty <= 0) {
    return { lineTotal: 0, discountAmount: 0, taxAmount: 0, netLineTotal: 0 };
  }
  const ratio = Math.min(1, returnQty / receivedQty);
  return {
    lineTotal: roundMoney(source.lineTotal * ratio),
    discountAmount: roundMoney(source.discountAmount * ratio),
    taxAmount: roundMoney(source.taxAmount * ratio),
    netLineTotal: roundMoney(source.netLineTotal * ratio),
  };
}
