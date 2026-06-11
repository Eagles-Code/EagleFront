import type { AuthService } from '../auth/auth.service';
import {
  authHasModuleExportPermission,
  authHasModulePrintPermission,
  authHasModuleViewPermission,
} from '../permissions/document-action-permissions';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

const CORE_PRINT_EXPORT = 'core.print-export';
const CORE_PRINT_TEMPLATE = 'core.print-template';

function hasGlobal(auth: AuthService, action: string): boolean {
  const code = `${CORE_PRINT_EXPORT}.${action}`;
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}

export function authCanPrintReport(auth: AuthService, moduleResourceCode: string): boolean {
  if (authHasModulePrintPermission(auth, moduleResourceCode)) {
    return true;
  }

  return hasGlobal(auth, 'print') && authHasModuleViewPermission(auth, moduleResourceCode);
}

export function authCanExportPdf(auth: AuthService, moduleResourceCode: string): boolean {
  return (
    authHasModuleExportPermission(auth, moduleResourceCode) &&
    (hasGlobal(auth, 'export') || hasGlobal(auth, 'export-pdf'))
  );
}

export function authCanExportExcel(auth: AuthService, moduleResourceCode: string): boolean {
  return (
    authHasModuleExportPermission(auth, moduleResourceCode) &&
    (hasGlobal(auth, 'export') || hasGlobal(auth, 'export-excel'))
  );
}

export function authCanExportCsv(auth: AuthService, moduleResourceCode: string): boolean {
  return (
    authHasModuleExportPermission(auth, moduleResourceCode) &&
    (hasGlobal(auth, 'export') || hasGlobal(auth, 'export-csv'))
  );
}

export function authCanManagePrintTemplates(auth: AuthService): boolean {
  const view = buildEaglePermissionCode(CORE_PRINT_TEMPLATE, 'View');
  return auth.hasPermission(view) || auth.tokenHasPermission(view);
}

export function authCanCreatePrintTemplates(auth: AuthService): boolean {
  const create = buildEaglePermissionCode(CORE_PRINT_TEMPLATE, 'Create');
  return auth.hasPermission(create) || auth.tokenHasPermission(create);
}

export function authCanEditPrintTemplates(auth: AuthService): boolean {
  const edit = buildEaglePermissionCode(CORE_PRINT_TEMPLATE, 'Edit');
  return auth.hasPermission(edit) || auth.tokenHasPermission(edit);
}

export function printTemplateCreatePermission(): string {
  return buildEaglePermissionCode(CORE_PRINT_TEMPLATE, 'Create');
}

export function printTemplateEditPermission(): string {
  return buildEaglePermissionCode(CORE_PRINT_TEMPLATE, 'Edit');
}
