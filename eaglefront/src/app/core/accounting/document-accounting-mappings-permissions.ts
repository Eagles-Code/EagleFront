import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const DOCUMENT_ACCOUNTING_MAPPING_PERMISSIONS = {
  view: buildEaglePermissionCode('accounting.mapping', 'View'),
  create: buildEaglePermissionCode('accounting.mapping', 'Create'),
  edit: buildEaglePermissionCode('accounting.mapping', 'Edit'),
  delete: buildEaglePermissionCode('accounting.mapping', 'Delete'),
} as const;

export function authHasDocumentAccountingMappingPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
