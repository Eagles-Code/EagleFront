import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const PARTNER_LEDGER_PERMISSIONS = {
  view: buildEaglePermissionCode('accounting.partner-ledger', 'View'),
} as const;

export function authHasPartnerLedgerPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
