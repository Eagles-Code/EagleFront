import type { UserNotificationDto } from './notifications.service';

/** Backend `ReferenceEntityType` values used for notification deep links. */
export const NotificationReferenceEntityType = {
  SalesInvoice: 1,
  PurchaseInvoice: 2,
  SalesReturn: 3,
  PurchaseReturn: 4,
  TreasuryTransaction: 5,
  InventoryTransfer: 6,
  Expense: 7,
  JournalEntry: 8,
  InventoryCount: 9,
  PartnerSettlement: 10,
  InvoicePayment: 11,
  Shift: 12,
  Approval: 13,
  Product: 14,
  Partner: 15,
  InventoryOpeningBalance: 16,
  PayrollRun: 17,
  MaintenanceWorkOrder: 18,
  MaintenanceDeviceReceipt: 19,
  Safe: 20,
  BankAccount: 21,
  Employee: 22,
  LeaveRequest: 23,
  LoanRequest: 24,
  MissionRequest: 25,
  OvertimeRequest: 26,
  PermissionRequest: 27,
  AttendanceAdjustment: 28,
  AllowanceRequest: 29,
  TrainingRequest: 30,
  CertificateRequest: 31,
  PerformanceReview: 32,
  DisciplinaryAction: 33,
  ShiftChangeRequest: 34,
  StockRequest: 35,
  InventoryTransferDiscrepancy: 36,
  PurchaseRequest: 37,
  PurchaseOrder: 38,
  SalesQuotation: 39,
} as const;

const HR_REQUEST_TYPES = new Set<number>([
  NotificationReferenceEntityType.LoanRequest,
  NotificationReferenceEntityType.MissionRequest,
  NotificationReferenceEntityType.OvertimeRequest,
  NotificationReferenceEntityType.PermissionRequest,
  NotificationReferenceEntityType.AttendanceAdjustment,
  NotificationReferenceEntityType.AllowanceRequest,
  NotificationReferenceEntityType.CertificateRequest,
  NotificationReferenceEntityType.ShiftChangeRequest,
]);

const GUID_IN_TEXT =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function isGuidLike(value: string | null | undefined): boolean {
  const s = value?.trim() ?? '';
  return s.length >= 32 && s.includes('-');
}

function extractGuidFromText(value: string | null | undefined): string | null {
  const match = value?.match(GUID_IN_TEXT);
  return match?.[0]?.toLowerCase() ?? null;
}

const NOTIFICATION_TYPE_TO_ENTITY_TYPE: Partial<Record<number, number>> = {
  29: NotificationReferenceEntityType.SalesInvoice,
  30: NotificationReferenceEntityType.SalesReturn,
  21: NotificationReferenceEntityType.PurchaseInvoice,
  22: NotificationReferenceEntityType.JournalEntry,
  23: NotificationReferenceEntityType.JournalEntry,
  24: NotificationReferenceEntityType.InventoryTransfer,
  25: NotificationReferenceEntityType.InventoryTransfer,
  6: NotificationReferenceEntityType.StockRequest,
  7: NotificationReferenceEntityType.StockRequest,
  8: NotificationReferenceEntityType.StockRequest,
  9: NotificationReferenceEntityType.InventoryTransfer,
  10: NotificationReferenceEntityType.InventoryTransfer,
  11: NotificationReferenceEntityType.InventoryTransfer,
  12: NotificationReferenceEntityType.InventoryTransfer,
  13: NotificationReferenceEntityType.InventoryTransferDiscrepancy,
  14: NotificationReferenceEntityType.InventoryTransferDiscrepancy,
  15: NotificationReferenceEntityType.PurchaseRequest,
  16: NotificationReferenceEntityType.PurchaseRequest,
  17: NotificationReferenceEntityType.PurchaseRequest,
  18: NotificationReferenceEntityType.PurchaseOrder,
  19: NotificationReferenceEntityType.PurchaseOrder,
  20: NotificationReferenceEntityType.PurchaseOrder,
  27: NotificationReferenceEntityType.TreasuryTransaction,
  28: NotificationReferenceEntityType.TreasuryTransaction,
  31: NotificationReferenceEntityType.LeaveRequest,
  32: NotificationReferenceEntityType.LoanRequest,
  33: NotificationReferenceEntityType.Expense,
  34: NotificationReferenceEntityType.InventoryCount,
  35: NotificationReferenceEntityType.MaintenanceWorkOrder,
  36: NotificationReferenceEntityType.MaintenanceWorkOrder,
  37: NotificationReferenceEntityType.MaintenanceWorkOrder,
  38: NotificationReferenceEntityType.MaintenanceWorkOrder,
  39: NotificationReferenceEntityType.MaintenanceWorkOrder,
  3: NotificationReferenceEntityType.Approval,
};

function resolveReferenceEntityType(n: UserNotificationDto): number | null {
  const refType = n.referenceEntityType;
  if (refType != null && refType > 0) {
    return refType;
  }
  const mapped = NOTIFICATION_TYPE_TO_ENTITY_TYPE[n.type];
  if (mapped != null) {
    return mapped;
  }
  return null;
}

function resolveReferencePublicId(n: UserNotificationDto): string | null {
  const direct = n.referenceEntityPublicId?.trim();
  if (direct && isGuidLike(direct)) {
    return direct.toLowerCase();
  }

  for (const text of [n.messageAr, n.messageEn, n.titleAr, n.titleEn]) {
    const guid = extractGuidFromText(text);
    if (guid) {
      return guid;
    }
  }

  return null;
}

export function notificationRouteFor(n: UserNotificationDto): string[] | null {
  return notificationReferenceRoute(resolveReferenceEntityType(n), resolveReferencePublicId(n));
}

export function notificationReferenceRoute(
  referenceEntityType: number | null | undefined,
  referenceEntityPublicId: string | null | undefined,
): string[] | null {
  if (referenceEntityType == null) {
    return null;
  }

  switch (referenceEntityType) {
    case NotificationReferenceEntityType.InvoicePayment:
      return ['/app/treasury/invoice-payments'];
    case NotificationReferenceEntityType.Shift:
      return ['/app/sales/shifts'];
    case NotificationReferenceEntityType.Approval:
      return ['/app/hr/approvals'];
    case NotificationReferenceEntityType.InventoryOpeningBalance:
      return ['/app/inventory/opening-balances'];
    case NotificationReferenceEntityType.PayrollRun:
      return ['/app/hr/payroll'];
    case NotificationReferenceEntityType.BankAccount:
      return ['/app/treasury/bank-accounts'];
    case NotificationReferenceEntityType.DisciplinaryAction:
      return ['/app/hr/disciplinary'];
  }

  const publicId = referenceEntityPublicId?.trim();
  if (!publicId) {
    return null;
  }

  switch (referenceEntityType) {
    case NotificationReferenceEntityType.SalesInvoice:
      return ['/app/sales/invoices', publicId];
    case NotificationReferenceEntityType.PurchaseInvoice:
      return ['/app/purchases/invoices', publicId];
    case NotificationReferenceEntityType.SalesReturn:
      return ['/app/sales/returns', publicId];
    case NotificationReferenceEntityType.PurchaseReturn:
      return ['/app/purchases/returns', publicId];
    case NotificationReferenceEntityType.TreasuryTransaction:
      return ['/app/treasury/transactions', publicId, 'edit'];
    case NotificationReferenceEntityType.InventoryTransfer:
      return ['/app/inventory/transfers', publicId];
    case NotificationReferenceEntityType.Expense:
      return ['/app/treasury/expenses', publicId, 'edit'];
    case NotificationReferenceEntityType.JournalEntry:
      return ['/app/journal-entries', publicId];
    case NotificationReferenceEntityType.InventoryCount:
      return ['/app/inventory/count-sessions', publicId];
    case NotificationReferenceEntityType.Product:
      return ['/app/products/products', publicId, 'edit'];
    case NotificationReferenceEntityType.Partner:
      return ['/app/partners', publicId];
    case NotificationReferenceEntityType.MaintenanceWorkOrder:
      return ['/app/maintenance/work-orders', publicId];
    case NotificationReferenceEntityType.MaintenanceDeviceReceipt:
      return ['/app/maintenance/work-orders', publicId];
    case NotificationReferenceEntityType.Safe:
      return ['/app/treasury/safes', publicId, 'edit'];
    case NotificationReferenceEntityType.Employee:
      return ['/app/hr/employees', publicId];
    case NotificationReferenceEntityType.LeaveRequest:
      return ['/app/hr/leave-requests', publicId];
    case NotificationReferenceEntityType.TrainingRequest:
      return ['/app/hr/training', publicId];
    case NotificationReferenceEntityType.PerformanceReview:
      return ['/app/hr/performance', publicId];
    case NotificationReferenceEntityType.StockRequest:
      return ['/app/inventory/stock-requests', publicId];
    case NotificationReferenceEntityType.InventoryTransferDiscrepancy:
      return ['/app/inventory/discrepancies', publicId];
    case NotificationReferenceEntityType.PurchaseRequest:
      return ['/app/purchases/requests', publicId];
    case NotificationReferenceEntityType.PurchaseOrder:
      return ['/app/purchases/orders', publicId];
    case NotificationReferenceEntityType.SalesQuotation:
      return ['/app/sales/quotations', publicId];
    default:
      if (HR_REQUEST_TYPES.has(referenceEntityType)) {
        return ['/app/hr/requests', publicId];
      }
      return null;
  }
}
