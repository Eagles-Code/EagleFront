import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/**
 * Expense categories API permissions (`treasury.expense-category.*` / `Treasury.ExpenseCategory.*`).
 * Matches `06-TREASURY-SETUP.md` and identity permission catalog `treasury.expense-category`.
 */
export const EXPENSE_CATEGORY_PERMISSIONS = {
  view: buildEaglePermissionCode('treasury.expense-category', 'View'),
  create: buildEaglePermissionCode('treasury.expense-category', 'Create'),
  edit: buildEaglePermissionCode('treasury.expense-category', 'Edit'),
  delete: buildEaglePermissionCode('treasury.expense-category', 'Delete'),
} as const;

export function authHasExpenseCategoryPermission(auth: AuthService, code: string): boolean {
  return auth.hasPermission(code) || auth.tokenHasPermission(code);
}
