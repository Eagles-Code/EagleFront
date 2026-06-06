/** Persisted payroll list branch filter (survives navigation from create/detail). */
export const PAYROLL_LIST_BRANCH_STORAGE_KEY = 'eagle.hr.payroll.listBranchPublicId';

/** Persisted HR reports branch filter. */
export const HR_REPORT_BRANCH_STORAGE_KEY = 'eagle.hr.reports.branchPublicId';

export function readStoredHrBranch(key: string): string | null {
  if (typeof sessionStorage === 'undefined') {
    return null;
  }
  try {
    const v = sessionStorage.getItem(key)?.trim();
    return v || null;
  } catch {
    return null;
  }
}

export function writeStoredHrBranch(key: string, publicId: string | null | undefined): void {
  if (typeof sessionStorage === 'undefined') {
    return;
  }
  try {
    const t = publicId?.trim();
    if (t) {
      sessionStorage.setItem(key, t);
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {
    /* ignore quota / private mode */
  }
}

/** Prefer stored list branch, then session token branch, then first lookup row. */
export function resolveDefaultHrBranchPublicId(
  stored: string | null,
  tokenBranch: string | null,
  branches: readonly { publicId: string }[],
): string {
  const s = stored?.trim();
  if (s) {
    return s;
  }
  const t = tokenBranch?.trim();
  if (t) {
    return t;
  }
  if (branches.length > 0) {
    return branches[0].publicId.trim();
  }
  return '';
}
