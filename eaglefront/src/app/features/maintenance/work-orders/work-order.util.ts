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

export function workOrderStatusBadgeClass(status: MaintenanceWorkOrderStatusValue): string {
  switch (status) {
    case MaintenanceWorkOrderStatus.Open:
      return 'mwo-badge--open';
    case MaintenanceWorkOrderStatus.InProgress:
      return 'mwo-badge--in-progress';
    case MaintenanceWorkOrderStatus.ReadyForInvoice:
      return 'mwo-badge--ready';
    case MaintenanceWorkOrderStatus.Closed:
      return 'mwo-badge--closed';
    default:
      return '';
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
