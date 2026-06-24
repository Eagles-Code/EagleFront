import type { AuthService } from '../auth/auth.service';

/** Cheques API permissions (`treasury.cheque.*`). */
export const CHEQUE_PERMISSIONS = {
  view: 'treasury.cheque.view',
  deposit: 'treasury.cheque.deposit',
  clear: 'treasury.cheque.clear',
} as const;

export function authHasChequePermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
