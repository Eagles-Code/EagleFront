import type { AuthService } from '../auth/auth.service';
import {
  authHasPurchaseOrderApprovePermission,
  authHasPurchaseOrderCreatePermission,
  authHasPurchaseOrderViewPermission,
} from './purchase-order-permissions';

/** GRN reuses purchase-order permissions until dedicated seeds exist. */
export function authHasGoodsReceiptViewPermission(auth: AuthService): boolean {
  return authHasPurchaseOrderViewPermission(auth);
}

export function authHasGoodsReceiptCreatePermission(auth: AuthService): boolean {
  return authHasPurchaseOrderCreatePermission(auth);
}

export function authHasGoodsReceiptPostPermission(auth: AuthService): boolean {
  return authHasPurchaseOrderApprovePermission(auth);
}
