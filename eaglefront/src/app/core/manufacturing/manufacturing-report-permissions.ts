import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const MANUFACTURING_REPORT_PERMISSIONS = {
  view: buildEaglePermissionCode('manufacturing.report', 'View'),
  export: buildEaglePermissionCode('manufacturing.report', 'Export'),
} as const;

const viewAliases = [
  MANUFACTURING_REPORT_PERMISSIONS.view,
  'manufacturing.report.view',
  'Manufacturing.Report.View',
] as const;

const exportAliases = [
  MANUFACTURING_REPORT_PERMISSIONS.export,
  'manufacturing.report.export',
  'Manufacturing.Report.Export',
] as const;

function hasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasManufacturingReportViewPermission(auth: AuthService): boolean {
  return hasAny(auth, viewAliases);
}

export function authHasManufacturingReportExportPermission(auth: AuthService): boolean {
  return hasAny(auth, exportAliases);
}
