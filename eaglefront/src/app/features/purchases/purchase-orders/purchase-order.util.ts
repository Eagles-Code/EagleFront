import {
  DocumentStatus,
  type DocumentStatusValue,
} from '../../../core/purchases/purchase-order.model';
import type { LocaleId } from '../../../core/i18n/locale.util';

export interface PurchaseOrderDefaultTaxRate {
  publicId: string;
  rate: number;
  nameAr: string;
  nameEn: string;
}

export function resolveDefaultTaxRate(
  items: { publicId: string; rate: number; nameAr: string; nameEn: string; isDefault: boolean; isActive: boolean }[],
): PurchaseOrderDefaultTaxRate | null {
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

export function calcPurchaseOrderLineAmounts(
  qty: number,
  unitCost: number,
  discountAmount = 0,
  taxRatePercent = 0,
): {
  lineTotal: number;
  taxAmount: number;
  netLineTotal: number;
} {
  const lineTotal = roundMoney(qty * unitCost);
  const discounted = roundMoney(Math.max(0, lineTotal - discountAmount));
  const taxAmount =
    taxRatePercent > 0 ? roundMoney(discounted * (taxRatePercent / 100)) : 0;
  const netLineTotal = roundMoney(discounted + taxAmount);
  return { lineTotal, taxAmount, netLineTotal };
}

export function purchaseOrderStatusLabelKey(status: DocumentStatusValue): string {
  return `purchaseOrderManagement.status.${status}`;
}

export function purchaseOrderStatusBadgeClass(status: DocumentStatusValue): string {
  switch (status) {
    case DocumentStatus.Draft:
      return 'po-badge--draft';
    case DocumentStatus.Posted:
      return 'po-badge--posted';
    case DocumentStatus.UnderDelivery:
      return 'po-badge--delivery';
    case DocumentStatus.Closed:
      return 'po-badge--closed';
    case DocumentStatus.Cancelled:
      return 'po-badge--cancelled';
    default:
      return 'po-badge--unknown';
  }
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

export function formatPurchaseOrderDate(dateLike: string | null | undefined, lang: LocaleId): string {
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

export function formatPurchaseOrderFileSize(bytes: number): string {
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

export function canEditPurchaseOrder(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canPostPurchaseOrder(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canStartDeliveryPurchaseOrder(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Posted;
}

export function canCompletePurchaseOrder(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.UnderDelivery;
}

export function canCancelPurchaseOrder(status: DocumentStatusValue): boolean {
  return (
    status === DocumentStatus.Draft ||
    status === DocumentStatus.Posted ||
    status === DocumentStatus.UnderDelivery
  );
}

export type PurchaseOrderStatusFilter =
  | 'all'
  | typeof DocumentStatus.Draft
  | typeof DocumentStatus.Posted
  | typeof DocumentStatus.UnderDelivery
  | typeof DocumentStatus.Closed
  | typeof DocumentStatus.Cancelled;

export const PURCHASE_ORDER_STATUS_FILTERS: PurchaseOrderStatusFilter[] = [
  'all',
  DocumentStatus.Draft,
  DocumentStatus.Posted,
  DocumentStatus.UnderDelivery,
  DocumentStatus.Closed,
  DocumentStatus.Cancelled,
];

export function purchaseOrderStatusFilterKey(filter: PurchaseOrderStatusFilter): string {
  if (filter === 'all') {
    return 'purchaseOrderManagement.filterAll';
  }
  return purchaseOrderStatusLabelKey(filter);
}
