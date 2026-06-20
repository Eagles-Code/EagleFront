import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const SALES_RETURN_PERMISSIONS = {
  view: buildEaglePermissionCode('sales.return', 'View'),
  create: buildEaglePermissionCode('sales.return', 'Create'),
  edit: buildEaglePermissionCode('sales.return', 'Edit'),
  approve: buildEaglePermissionCode('sales.return', 'Approve'),
  delete: buildEaglePermissionCode('sales.return', 'Delete'),
  print: buildEaglePermissionCode('sales.return', 'Print'),
} as const;

const viewAliases = [
  SALES_RETURN_PERMISSIONS.view,
  'sales.return.view',
  'Sales.Return.View',
] as const;

const createAliases = [
  SALES_RETURN_PERMISSIONS.create,
  'sales.return.create',
  'Sales.Return.Create',
] as const;

const editAliases = [
  SALES_RETURN_PERMISSIONS.edit,
  'sales.return.edit',
  'Sales.Return.Edit',
] as const;

const approveAliases = [
  SALES_RETURN_PERMISSIONS.approve,
  'sales.return.approve',
  'Sales.Return.Approve',
] as const;

const deleteAliases = [
  SALES_RETURN_PERMISSIONS.delete,
  'sales.return.delete',
  'Sales.Return.Delete',
] as const;

const printAliases = [
  SALES_RETURN_PERMISSIONS.print,
  'sales.return.print',
  'Sales.Return.Print',
] as const;

export function authHasSalesReturnViewPermission(auth: AuthService): boolean {
  return viewAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesReturnCreatePermission(auth: AuthService): boolean {
  return createAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesReturnEditPermission(auth: AuthService): boolean {
  return editAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesReturnApprovePermission(auth: AuthService): boolean {
  return approveAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesReturnDeletePermission(auth: AuthService): boolean {
  return deleteAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasSalesReturnPrintPermission(auth: AuthService): boolean {
  return printAliases.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}
