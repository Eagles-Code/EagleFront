import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const SALES_INVOICE_PERMISSIONS = {
  view: buildEaglePermissionCode('sales.invoice', 'View'),
  create: buildEaglePermissionCode('sales.invoice', 'Create'),
  edit: buildEaglePermissionCode('sales.invoice', 'Edit'),
  approve: buildEaglePermissionCode('sales.invoice', 'Approve'),
  print: buildEaglePermissionCode('sales.invoice', 'Print'),
} as const;

const viewAliases = [
  SALES_INVOICE_PERMISSIONS.view,
  'sales.invoice.view',
  'Sales.Invoice.View',
] as const;

const createAliases = [
  SALES_INVOICE_PERMISSIONS.create,
  'sales.invoice.create',
  'Sales.Invoice.Create',
] as const;

const editAliases = [
  SALES_INVOICE_PERMISSIONS.edit,
  'sales.invoice.edit',
  'Sales.Invoice.Edit',
] as const;

const approveAliases = [
  SALES_INVOICE_PERMISSIONS.approve,
  'sales.invoice.approve',
  'Sales.Invoice.Approve',
] as const;

const printAliases = [
  SALES_INVOICE_PERMISSIONS.print,
  'sales.invoice.print',
  'Sales.Invoice.Print',
] as const;

const settingsViewAliases = [
  buildEaglePermissionCode('core.device-settings', 'View'),
  buildEaglePermissionCode('core.settings', 'View'),
  'core.device-settings.view',
  'Core.DeviceSettings.View',
  'core.settings.view',
  'Core.Settings.View',
] as const;

const orgSettingsEditAliases = [
  buildEaglePermissionCode('core.settings', 'Edit'),
  'core.settings.edit',
  'Core.Settings.Edit',
] as const;

const deviceSettingsEditAliases = [
  buildEaglePermissionCode('core.device-settings', 'Edit'),
  'core.device-settings.edit',
  'Core.DeviceSettings.Edit',
] as const;

export function authHasSalesInvoiceViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesInvoiceCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesInvoiceEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesInvoiceApprovePermission(auth: AuthService): boolean {
  return approveAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesInvoicePrintPermission(auth: AuthService): boolean {
  return printAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesSettingsViewPermission(auth: AuthService): boolean {
  return settingsViewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesOrgSettingsEditPermission(auth: AuthService): boolean {
  return orgSettingsEditAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesDeviceSettingsEditPermission(auth: AuthService): boolean {
  return deviceSettingsEditAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
