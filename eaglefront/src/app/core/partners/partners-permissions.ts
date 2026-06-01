import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** Partner permissions — aligned with `partners.partner` in permission-catalog. */
export const PARTNERS_PARTNER_PERMISSIONS = {
  view: buildEaglePermissionCode('partners.partner', 'View'),
  create: buildEaglePermissionCode('partners.partner', 'Create'),
  edit: buildEaglePermissionCode('partners.partner', 'Edit'),
  delete: buildEaglePermissionCode('partners.partner', 'Delete'),
} as const;
