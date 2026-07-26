import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const CHAT_PERMISSIONS = {
  view: buildEaglePermissionCode('platform.chat', 'View'),
  create: buildEaglePermissionCode('platform.chat', 'Create'),
  edit: buildEaglePermissionCode('platform.chat', 'Edit'),
} as const;
