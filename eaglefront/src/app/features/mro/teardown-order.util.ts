import type { I18nService } from '../../core/i18n/i18n.service';
import {
  TeardownLineDestination,
  TeardownLineStatus,
  TeardownOrderReason,
  TeardownOrderStatus,
  type TeardownLineDestinationValue,
  type TeardownLineStatusValue,
  type TeardownOrderReasonValue,
  type TeardownOrderStatusValue,
} from '../../core/mro/teardown-order.model';

export function teardownOrderStatusLabel(
  i18n: I18nService,
  status: TeardownOrderStatusValue,
): string {
  return i18n.translate(`teardownOrderManagement.status.${status}`);
}

export function teardownOrderReasonLabel(
  i18n: I18nService,
  reason: TeardownOrderReasonValue,
): string {
  return i18n.translate(`teardownOrderManagement.reason.${reason}`);
}

export function teardownLineStatusLabel(
  i18n: I18nService,
  status: TeardownLineStatusValue,
): string {
  return i18n.translate(`teardownOrderDetail.lineStatus.${status}`);
}

export function teardownLineDestinationLabel(
  i18n: I18nService,
  destination: TeardownLineDestinationValue,
): string {
  return i18n.translate(`teardownOrderDetail.destination.${destination}`);
}

export function teardownOrderStatusBadgeClass(status: TeardownOrderStatusValue): string {
  switch (status) {
    case TeardownOrderStatus.Draft:
      return 'mro-badge--draft';
    case TeardownOrderStatus.Confirmed:
      return 'mro-badge--confirmed';
    case TeardownOrderStatus.PartiallyReinstalled:
      return 'mro-badge--partial';
    case TeardownOrderStatus.Closed:
      return 'mro-badge--closed';
    case TeardownOrderStatus.Cancelled:
      return 'mro-badge--cancelled';
    default:
      return 'mro-badge--draft';
  }
}

export function teardownLineStatusBadgeClass(status: TeardownLineStatusValue): string {
  switch (status) {
    case TeardownLineStatus.Removed:
      return 'mro-badge--removed';
    case TeardownLineStatus.Allocated:
      return 'mro-badge--allocated';
    case TeardownLineStatus.PendingReturn:
      return 'mro-badge--pending';
    case TeardownLineStatus.Reinstalled:
      return 'mro-badge--reinstalled';
    default:
      return 'mro-badge--draft';
  }
}

export function teardownOrderCanEditDraft(status: TeardownOrderStatusValue): boolean {
  return status === TeardownOrderStatus.Draft;
}

export function teardownOrderCanConfirm(status: TeardownOrderStatusValue): boolean {
  return status === TeardownOrderStatus.Draft;
}

export function teardownOrderCanClose(status: TeardownOrderStatusValue): boolean {
  return (
    status === TeardownOrderStatus.Confirmed || status === TeardownOrderStatus.PartiallyReinstalled
  );
}

export function teardownOrderCanAllocateOrReinstall(status: TeardownOrderStatusValue): boolean {
  return (
    status === TeardownOrderStatus.Confirmed || status === TeardownOrderStatus.PartiallyReinstalled
  );
}

export function formatTeardownDate(i18n: I18nService, dateLike?: string | null): string {
  if (!dateLike) {
    return '—';
  }
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  return d.toLocaleDateString(i18n.lang() === 'en' ? 'en-GB' : 'ar-EG', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function userInitials(nameAr: string, nameEn: string, lang: string): string {
  const name = (lang === 'en' ? nameEn : nameAr) || nameAr || nameEn || '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export const TEARDOWN_ORDER_REASON_OPTIONS = [
  TeardownOrderReason.MaintenanceRepair,
  TeardownOrderReason.Refurbishment,
  TeardownOrderReason.ComponentHarvesting,
] as const;

export const TEARDOWN_LINE_DESTINATION_ALLOCATE_OPTIONS = [
  TeardownLineDestination.AllocatedToProduction,
  TeardownLineDestination.AllocatedToMaintenance,
] as const;

export const TEARDOWN_REINSTALL_SOURCE_OPTIONS = [
  1, 2, 3,
] as const;

export interface FlattenedTeardownLineRow {
  linePublicId: string;
  orderPublicId: string;
  documentNo: string;
  parentSerialNo: string;
  productCode: string;
  productNameAr: string;
  productNameEn: string;
  removedSerialNumber?: string | null;
  lineStatus: TeardownLineStatusValue;
  storageLocationCode?: string | null;
  referenceDate?: string | null;
}

export function daysSinceTeardown(referenceDate?: string | null): number {
  if (!referenceDate) {
    return 0;
  }
  const d = new Date(referenceDate);
  if (Number.isNaN(d.getTime())) {
    return 0;
  }
  const diff = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

export function flattenPendingTeardownLines(
  orders: Array<{
    publicId: string;
    documentNo: string;
    parentSerialNo: string;
    createdAt?: string | null;
    updatedAt?: string | null;
    lines: Array<{
      publicId: string;
      productCode?: string;
      productNameAr?: string;
      productNameEn?: string;
      removedSerialNumber?: string | null;
      lineStatus: TeardownLineStatusValue;
      storageLocationCode?: string | null;
    }>;
  }>,
): FlattenedTeardownLineRow[] {
  const rows: FlattenedTeardownLineRow[] = [];
  for (const order of orders) {
    const refDate = order.updatedAt ?? order.createdAt;
    for (const line of order.lines) {
      if (
        line.lineStatus !== TeardownLineStatus.Removed &&
        line.lineStatus !== TeardownLineStatus.PendingReturn
      ) {
        continue;
      }
      rows.push({
        linePublicId: line.publicId,
        orderPublicId: order.publicId,
        documentNo: order.documentNo,
        parentSerialNo: order.parentSerialNo,
        productCode: line.productCode ?? '—',
        productNameAr: line.productNameAr ?? '',
        productNameEn: line.productNameEn ?? '',
        removedSerialNumber: line.removedSerialNumber,
        lineStatus: line.lineStatus,
        storageLocationCode: line.storageLocationCode,
        referenceDate: refDate ?? null,
      });
    }
  }
  return rows;
}

export type AgingBucketKey = '0-5' | '6-10' | '11-20' | '21-30' | '30+';

export function agingBucketForDays(days: number): AgingBucketKey {
  if (days <= 5) return '0-5';
  if (days <= 10) return '6-10';
  if (days <= 20) return '11-20';
  if (days <= 30) return '21-30';
  return '30+';
}
