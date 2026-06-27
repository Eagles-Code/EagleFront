import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const MAINTENANCE_WORK_ORDER_PERMISSIONS = {
  view: buildEaglePermissionCode('maintenance.work-order', 'View'),
  create: buildEaglePermissionCode('maintenance.work-order', 'Create'),
  edit: buildEaglePermissionCode('maintenance.work-order', 'Edit'),
  approve: buildEaglePermissionCode('maintenance.work-order', 'Approve'),
  delete: buildEaglePermissionCode('maintenance.work-order', 'Delete'),
  print: buildEaglePermissionCode('maintenance.work-order', 'Print'),
} as const;

const viewAliases = [
  MAINTENANCE_WORK_ORDER_PERMISSIONS.view,
  'maintenance.work-order.view',
  'Maintenance.WorkOrder.View',
] as const;

const createAliases = [
  MAINTENANCE_WORK_ORDER_PERMISSIONS.create,
  'maintenance.work-order.create',
  'Maintenance.WorkOrder.Create',
] as const;

const editAliases = [
  MAINTENANCE_WORK_ORDER_PERMISSIONS.edit,
  'maintenance.work-order.edit',
  'Maintenance.WorkOrder.Edit',
] as const;

const approveAliases = [
  MAINTENANCE_WORK_ORDER_PERMISSIONS.approve,
  'maintenance.work-order.approve',
  'Maintenance.WorkOrder.Approve',
] as const;

const deleteAliases = [
  MAINTENANCE_WORK_ORDER_PERMISSIONS.delete,
  'maintenance.work-order.delete',
  'Maintenance.WorkOrder.Delete',
] as const;

const printAliases = [
  MAINTENANCE_WORK_ORDER_PERMISSIONS.print,
  'maintenance.work-order.print',
  'Maintenance.WorkOrder.Print',
] as const;

export function authHasMaintenanceWorkOrderViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasMaintenanceWorkOrderCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasMaintenanceWorkOrderEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasMaintenanceWorkOrderApprovePermission(auth: AuthService): boolean {
  return approveAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasMaintenanceWorkOrderDeletePermission(auth: AuthService): boolean {
  return deleteAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasMaintenanceWorkOrderPrintPermission(auth: AuthService): boolean {
  return printAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
