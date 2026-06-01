import { buildEaglePermissionCode } from '../permissions/permission-catalog';

/** Catalog product permissions — aligned with `catalog.product` in permission-catalog. */
export const CATALOG_PRODUCT_PERMISSIONS = {
  view: buildEaglePermissionCode('catalog.product', 'View'),
  create: buildEaglePermissionCode('catalog.product', 'Create'),
  edit: buildEaglePermissionCode('catalog.product', 'Edit'),
  delete: buildEaglePermissionCode('catalog.product', 'Delete'),
} as const;
