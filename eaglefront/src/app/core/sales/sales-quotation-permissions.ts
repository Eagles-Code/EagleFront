import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const SALES_QUOTATION_PERMISSIONS = {
  view: buildEaglePermissionCode('sales.quotation', 'View'),
  create: buildEaglePermissionCode('sales.quotation', 'Create'),
  edit: buildEaglePermissionCode('sales.quotation', 'Edit'),
  approve: buildEaglePermissionCode('sales.quotation', 'Approve'),
  print: buildEaglePermissionCode('sales.quotation', 'Print'),
} as const;

const viewAliases = [
  SALES_QUOTATION_PERMISSIONS.view,
  'sales.quotation.view',
  'Sales.Quotation.View',
] as const;

const createAliases = [
  SALES_QUOTATION_PERMISSIONS.create,
  'sales.quotation.create',
  'Sales.Quotation.Create',
] as const;

const editAliases = [
  SALES_QUOTATION_PERMISSIONS.edit,
  'sales.quotation.edit',
  'Sales.Quotation.Edit',
] as const;

const approveAliases = [
  SALES_QUOTATION_PERMISSIONS.approve,
  'sales.quotation.approve',
  'Sales.Quotation.Approve',
] as const;

const printAliases = [
  SALES_QUOTATION_PERMISSIONS.print,
  'sales.quotation.print',
  'Sales.Quotation.Print',
] as const;

export function authHasSalesQuotationViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesQuotationCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesQuotationEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesQuotationApprovePermission(auth: AuthService): boolean {
  return approveAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesQuotationPrintPermission(auth: AuthService): boolean {
  return printAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
