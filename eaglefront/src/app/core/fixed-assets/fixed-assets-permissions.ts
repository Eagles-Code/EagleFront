import type { AuthService } from '../auth/auth.service';
import { buildEaglePermissionCode } from '../permissions/permission-catalog';

export const FIXED_ASSETS_CATEGORY_PERMISSIONS = {
  view: buildEaglePermissionCode('fixed-assets.category', 'View'),
  create: buildEaglePermissionCode('fixed-assets.category', 'Create'),
  edit: buildEaglePermissionCode('fixed-assets.category', 'Edit'),
  delete: buildEaglePermissionCode('fixed-assets.category', 'Delete'),
} as const;

export const FIXED_ASSETS_ASSET_PERMISSIONS = {
  view: buildEaglePermissionCode('fixed-assets.asset', 'View'),
  create: buildEaglePermissionCode('fixed-assets.asset', 'Create'),
  edit: buildEaglePermissionCode('fixed-assets.asset', 'Edit'),
  approve: buildEaglePermissionCode('fixed-assets.asset', 'Approve'),
} as const;

export const FIXED_ASSETS_TRANSFER_PERMISSIONS = {
  view: buildEaglePermissionCode('fixed-assets.transfer', 'View'),
  create: buildEaglePermissionCode('fixed-assets.transfer', 'Create'),
} as const;

export const FIXED_ASSETS_DEPRECIATION_PERMISSIONS = {
  view: buildEaglePermissionCode('fixed-assets.depreciation', 'View'),
  create: buildEaglePermissionCode('fixed-assets.depreciation', 'Create'),
  approve: buildEaglePermissionCode('fixed-assets.depreciation', 'Approve'),
} as const;

export const FIXED_ASSETS_DISPOSAL_PERMISSIONS = {
  view: buildEaglePermissionCode('fixed-assets.disposal', 'View'),
  create: buildEaglePermissionCode('fixed-assets.disposal', 'Create'),
} as const;

export const FIXED_ASSETS_REPORT_PERMISSIONS = {
  view: buildEaglePermissionCode('fixed-assets.report', 'View'),
} as const;

const categoryViewAliases = [
  FIXED_ASSETS_CATEGORY_PERMISSIONS.view,
  'fixed-assets.category.view',
  'FixedAssets.Category.View',
] as const;

const categoryCreateAliases = [
  FIXED_ASSETS_CATEGORY_PERMISSIONS.create,
  'fixed-assets.category.create',
  'FixedAssets.Category.Create',
] as const;

const categoryEditAliases = [
  FIXED_ASSETS_CATEGORY_PERMISSIONS.edit,
  'fixed-assets.category.edit',
  'FixedAssets.Category.Edit',
] as const;

const categoryDeleteAliases = [
  FIXED_ASSETS_CATEGORY_PERMISSIONS.delete,
  'fixed-assets.category.delete',
  'FixedAssets.Category.Delete',
] as const;

const assetViewAliases = [
  FIXED_ASSETS_ASSET_PERMISSIONS.view,
  'fixed-assets.asset.view',
  'FixedAssets.Asset.View',
] as const;

const assetCreateAliases = [
  FIXED_ASSETS_ASSET_PERMISSIONS.create,
  'fixed-assets.asset.create',
  'FixedAssets.Asset.Create',
] as const;

const assetEditAliases = [
  FIXED_ASSETS_ASSET_PERMISSIONS.edit,
  'fixed-assets.asset.edit',
  'FixedAssets.Asset.Edit',
] as const;

const assetApproveAliases = [
  FIXED_ASSETS_ASSET_PERMISSIONS.approve,
  'fixed-assets.asset.approve',
  'FixedAssets.Asset.Approve',
] as const;

const transferCreateAliases = [
  FIXED_ASSETS_TRANSFER_PERMISSIONS.create,
  'fixed-assets.transfer.create',
  'FixedAssets.Transfer.Create',
] as const;

const depreciationViewAliases = [
  FIXED_ASSETS_DEPRECIATION_PERMISSIONS.view,
  'fixed-assets.depreciation.view',
  'FixedAssets.Depreciation.View',
] as const;

const depreciationCreateAliases = [
  FIXED_ASSETS_DEPRECIATION_PERMISSIONS.create,
  'fixed-assets.depreciation.create',
  'FixedAssets.Depreciation.Create',
] as const;

const depreciationApproveAliases = [
  FIXED_ASSETS_DEPRECIATION_PERMISSIONS.approve,
  'fixed-assets.depreciation.approve',
  'FixedAssets.Depreciation.Approve',
] as const;

const disposalCreateAliases = [
  FIXED_ASSETS_DISPOSAL_PERMISSIONS.create,
  'fixed-assets.disposal.create',
  'FixedAssets.Disposal.Create',
] as const;

const reportViewAliases = [
  FIXED_ASSETS_REPORT_PERMISSIONS.view,
  'fixed-assets.report.view',
  'FixedAssets.Report.View',
] as const;

function hasAny(auth: AuthService, codes: readonly string[]): boolean {
  return codes.some((c) => auth.hasPermission(c) || auth.tokenHasPermission(c));
}

export function authHasFixedAssetsCategoryViewPermission(auth: AuthService): boolean {
  return hasAny(auth, categoryViewAliases);
}

export function authHasFixedAssetsCategoryCreatePermission(auth: AuthService): boolean {
  return hasAny(auth, categoryCreateAliases);
}

export function authHasFixedAssetsCategoryEditPermission(auth: AuthService): boolean {
  return hasAny(auth, categoryEditAliases);
}

export function authHasFixedAssetsCategoryDeletePermission(auth: AuthService): boolean {
  return hasAny(auth, categoryDeleteAliases);
}

export function authHasFixedAssetsAssetViewPermission(auth: AuthService): boolean {
  return hasAny(auth, assetViewAliases);
}

export function authHasFixedAssetsAssetCreatePermission(auth: AuthService): boolean {
  return hasAny(auth, assetCreateAliases);
}

export function authHasFixedAssetsAssetEditPermission(auth: AuthService): boolean {
  return hasAny(auth, assetEditAliases);
}

export function authHasFixedAssetsAssetApprovePermission(auth: AuthService): boolean {
  return hasAny(auth, assetApproveAliases);
}

export function authHasFixedAssetsTransferCreatePermission(auth: AuthService): boolean {
  return hasAny(auth, transferCreateAliases);
}

export function authHasFixedAssetsDepreciationViewPermission(auth: AuthService): boolean {
  return hasAny(auth, depreciationViewAliases);
}

export function authHasFixedAssetsDepreciationCreatePermission(auth: AuthService): boolean {
  return hasAny(auth, depreciationCreateAliases);
}

export function authHasFixedAssetsDepreciationApprovePermission(auth: AuthService): boolean {
  return hasAny(auth, depreciationApproveAliases);
}

export function authHasFixedAssetsDisposalCreatePermission(auth: AuthService): boolean {
  return hasAny(auth, disposalCreateAliases);
}

export function authHasFixedAssetsReportViewPermission(auth: AuthService): boolean {
  return hasAny(auth, reportViewAliases);
}
