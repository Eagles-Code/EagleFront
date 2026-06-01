import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/**
 * Bank accounts API permissions (`treasury.bank.*` / `Treasury.Bank.*`).
 * Matches `06-TREASURY-SETUP.md` and identity permission catalog `treasury.bank`.
 */
export const BANK_ACCOUNT_PERMISSIONS = {
  view: buildEaglePermissionCode('treasury.bank', 'View'),
  create: buildEaglePermissionCode('treasury.bank', 'Create'),
  edit: buildEaglePermissionCode('treasury.bank', 'Edit'),
  delete: buildEaglePermissionCode('treasury.bank', 'Delete'),
} as const;

/** Profile and JWT (same rule as shell nav). */
export function authHasBankPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
