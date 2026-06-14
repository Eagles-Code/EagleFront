import {
  ApprovalActionType,
  ApprovalStatus,
  DocumentStatus,
  type ApprovalActionTypeValue,
  type ApprovalStatusValue,
  type DocumentStatusValue,
} from '../../../core/purchases/purchase-request.model';
import type { LocaleId } from '../../../core/i18n/locale.util';

const VAT_RATE = 0.15;

export { VAT_RATE };

export interface PurchaseRequestDefaultTaxRate {
  publicId: string;
  rate: number;
  nameAr: string;
  nameEn: string;
}

export function resolveDefaultTaxRate(
  items: { publicId: string; rate: number; nameAr: string; nameEn: string; isDefault: boolean; isActive: boolean }[],
): PurchaseRequestDefaultTaxRate | null {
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

export function calcLineAmounts(
  qty: number,
  unitCost: number,
  taxRatePercent = 0,
): {
  lineTotal: number;
  taxAmount: number;
  netLineTotal: number;
} {
  const lineTotal = roundMoney(qty * unitCost);
  const taxAmount =
    taxRatePercent > 0 ? roundMoney(lineTotal * (taxRatePercent / 100)) : 0;
  const netLineTotal = roundMoney(lineTotal + taxAmount);
  return { lineTotal, taxAmount, netLineTotal };
}

export function purchaseRequestStatusLabelKey(status: DocumentStatusValue): string {
  return `purchaseRequestManagement.status.${status}`;
}

export function purchaseRequestStatusBadgeClass(status: DocumentStatusValue): string {
  switch (status) {
    case DocumentStatus.Draft:
      return 'pr-badge--draft';
    case DocumentStatus.PendingApproval:
      return 'pr-badge--pending';
    case DocumentStatus.Approved:
    case DocumentStatus.Posted:
      return 'pr-badge--approved';
    case DocumentStatus.Closed:
      return 'pr-badge--closed';
    case DocumentStatus.UnderDelivery:
      return 'pr-badge--delivery';
    case DocumentStatus.Cancelled:
      return 'pr-badge--cancelled';
    default:
      return 'pr-badge--unknown';
  }
}

export function purchaseRequestApprovalStatusLabelKey(status: ApprovalStatusValue): string {
  return `purchaseRequestDetail.approvalStatus.${status}`;
}

export function purchaseRequestApprovalActionLabelKey(action: ApprovalActionTypeValue): string {
  return `purchaseRequestDetail.approvalAction.${action}`;
}

export function purchaseRequestApprovalActionIcon(action: ApprovalActionTypeValue): string {
  switch (action) {
    case ApprovalActionType.Submit:
      return 'send';
    case ApprovalActionType.Approve:
      return 'check_circle';
    case ApprovalActionType.Reject:
      return 'cancel';
    case ApprovalActionType.Cancel:
      return 'block';
    default:
      return 'radio_button_unchecked';
  }
}

export function calcDocumentTotals(lines: { lineTotal: number; taxAmount: number; netLineTotal: number }[]): {
  subTotal: number;
  taxAmount: number;
  netTotal: number;
} {
  const subTotal = roundMoney(lines.reduce((s, l) => s + l.lineTotal, 0));
  const taxAmount = roundMoney(lines.reduce((s, l) => s + l.taxAmount, 0));
  const netTotal = roundMoney(lines.reduce((s, l) => s + l.netLineTotal, 0));
  return { subTotal, taxAmount, netTotal };
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatPurchaseRequestDate(dateLike: string | null | undefined, lang: LocaleId): string {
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

export function formatPurchaseRequestDateTime(dateLike: string | null | undefined, lang: LocaleId): string {
  if (!dateLike?.trim()) {
    return '—';
  }
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
  return d.toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatPurchaseRequestFileSize(bytes: number): string {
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

export function isPurchaseRequestEditable(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canSubmitPurchaseRequest(status: DocumentStatusValue): boolean {
  return status === DocumentStatus.Draft;
}

export function canReviewPurchaseRequest(
  status: DocumentStatusValue,
  approvalStatus: ApprovalStatusValue,
): boolean {
  return status === DocumentStatus.PendingApproval && approvalStatus === ApprovalStatus.Pending;
}

export function canConvertPurchaseRequest(
  status: DocumentStatusValue,
  convertedOrderPublicId?: string | null,
): boolean {
  return status === DocumentStatus.Approved && !convertedOrderPublicId?.trim();
}
