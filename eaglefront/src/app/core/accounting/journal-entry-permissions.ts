import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** API permission codes for journal entries (`accounting.journal.*`). */
export const JOURNAL_ENTRY_PERMISSIONS = {
  view: buildEaglePermissionCode('accounting.journal', 'View'),
  create: buildEaglePermissionCode('accounting.journal', 'Create'),
  edit: buildEaglePermissionCode('accounting.journal', 'Edit'),
  delete: buildEaglePermissionCode('accounting.journal', 'Delete'),
} as const;
