import type { PagedResult } from './api-response.model';

/** `GET roles` row — docs/01 Auth-Identity. */
export interface RoleListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isSystemRole: boolean;
  isActive: boolean;
}

/** `GET roles/summary` — docs/01 Auth-Identity. */
export interface RolesSummaryDto {
  totalRoles: number;
  activeRoles: number;
  inactiveRoles: number;
  distinctPermissionCount: number;
  authorityCountDefinitionEn: string;
  authorityCountDefinitionAr: string;
  systemHealthPercent: number;
  growthPercentFromLastMonth: number;
  lastAuditSyncAt: string | null;
}

export interface RolesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
}

export type RolesSummaryQuery = Pick<RolesListQuery, 'includeInactive'>;

export interface RoleDetailPermissionDto {
  permissionPublicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

/** `GET roles/{publicId}` — docs/01 Auth-Identity. */
export interface RoleDetailDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
  isSystemRole: boolean;
  permissions: RoleDetailPermissionDto[];
}

/** `POST roles` — docs/01 Auth-Identity. */
export interface RoleCreatePayload {
  code: string;
  nameAr: string;
  nameEn: string;
}

/** `PUT roles/{publicId}` — docs/01 Auth-Identity. */
export interface RoleUpdatePayload {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}

/** `PUT roles/{publicId}/permissions` — docs/01 Auth-Identity. */
export interface ReplaceRolePermissionsPayload {
  rolePublicId: string;
  permissionPublicIds: string[];
}

/** `GET roles/permissions/lookup` item — docs/01 Auth-Identity. */
export interface PermissionLookupItemDto {
  publicId: string;
  code: string;
  module: string;
  nameAr: string;
  nameEn: string;
}

export type RolesPagedResult = PagedResult<RoleListItemDto>;
