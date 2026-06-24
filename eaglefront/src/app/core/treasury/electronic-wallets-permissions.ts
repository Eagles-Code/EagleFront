import type { AuthService } from '../auth/auth.service';
import { BANK_ACCOUNT_PERMISSIONS } from './bank-accounts-permissions';

/**
 * Electronic wallets reuse bank-account permissions on the API (`Treasury.Bank.*`).
 * Re-export for wallet-specific imports in feature modules.
 */
export const ELECTRONIC_WALLET_PERMISSIONS = BANK_ACCOUNT_PERMISSIONS;

export function authHasElectronicWalletPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
