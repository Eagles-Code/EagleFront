import type { AuthService } from '../auth/auth.service';
import { authHasModuleExportPermission } from '../permissions/document-action-permissions';

/** @deprecated Use {@link authHasModuleExportPermission} for the relevant resource. */
export function authHasPlatformFileExportPermission(auth: AuthService): boolean {
  return authHasModuleExportPermission(auth, 'inventory.movement')
    || authHasModuleExportPermission(auth, 'inventory.balance')
    || authHasModuleExportPermission(auth, 'hr.employee')
    || authHasModuleExportPermission(auth, 'hr.attendance');
}
