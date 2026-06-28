import type { I18nService } from '../../../core/i18n/i18n.service';
import {
  MaintenanceWorkOrderStatus,
  type MaintenanceWorkOrderStatusValue,
} from '../../../core/maintenance/maintenance-work-order.model';

export function workOrderStatusLabel(
  i18n: I18nService,
  status: MaintenanceWorkOrderStatusValue,
): string {
  return i18n.translate(`maintenanceWorkOrderManagement.status.${status}`);
}

/** Matches backend MaintenanceWorkOrderStatusRules.CanModifyParts */
export function workOrderCanModifyParts(status: MaintenanceWorkOrderStatusValue): boolean {
  return (
    status !== MaintenanceWorkOrderStatus.Closed &&
    status !== MaintenanceWorkOrderStatus.Completed &&
    status !== MaintenanceWorkOrderStatus.Delivered &&
    status !== MaintenanceWorkOrderStatus.Cancelled &&
    status !== MaintenanceWorkOrderStatus.ReadyForInvoice &&
    status !== MaintenanceWorkOrderStatus.ReadyForDelivery &&
    status !== MaintenanceWorkOrderStatus.Rejected
  );
}

/** Matches backend MaintenanceWorkOrderStatusRules.CanCompleteWorkOrder */
export function workOrderCanComplete(status: MaintenanceWorkOrderStatusValue): boolean {
  return workOrderCanModifyParts(status);
}

export function workOrderStatusBadgeClass(status: MaintenanceWorkOrderStatusValue): string {
  switch (status) {
    case MaintenanceWorkOrderStatus.Open:
    case MaintenanceWorkOrderStatus.Received:
      return 'mwo-badge--open';
    case MaintenanceWorkOrderStatus.InProgress:
    case MaintenanceWorkOrderStatus.UnderInspection:
    case MaintenanceWorkOrderStatus.Assigned:
      return 'mwo-badge--in-progress';
    case MaintenanceWorkOrderStatus.ReadyForInvoice:
    case MaintenanceWorkOrderStatus.Approved:
    case MaintenanceWorkOrderStatus.ReadyForDelivery:
      return 'mwo-badge--ready';
    case MaintenanceWorkOrderStatus.Closed:
    case MaintenanceWorkOrderStatus.Completed:
    case MaintenanceWorkOrderStatus.Delivered:
      return 'mwo-badge--closed';
    case MaintenanceWorkOrderStatus.WaitingCustomerApproval:
      return 'mwo-badge--waiting';
    case MaintenanceWorkOrderStatus.WaitingParts:
      return 'mwo-badge--parts';
    case MaintenanceWorkOrderStatus.Paused:
      return 'mwo-badge--paused';
    case MaintenanceWorkOrderStatus.Testing:
      return 'mwo-badge--testing';
    case MaintenanceWorkOrderStatus.Rejected:
    case MaintenanceWorkOrderStatus.Cancelled:
      return 'mwo-badge--cancelled';
    case MaintenanceWorkOrderStatus.Draft:
      return 'mwo-badge--draft';
    default:
      return 'mwo-badge--draft';
  }
}

export function customerInitials(nameAr: string, nameEn: string, lang: string): string {
  const name = (lang === 'en' ? nameEn : nameAr) || nameAr || nameEn || '?';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function formatWorkOrderDate(i18n: I18nService, dateLike?: string | null): string {
  if (!dateLike) {
    return '—';
  }
  const d = new Date(dateLike);
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  const locale = i18n.lang() === 'ar' ? 'ar-EG' : 'en-US';
  return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
}
