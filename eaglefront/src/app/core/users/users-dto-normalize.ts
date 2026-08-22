import type { RoleSummary } from '../models/identity.model';
import type { PagedResult } from '../models/api-response.model';
import { normalizeGuidString } from '../organizations/organization-dto-normalize';
import type { UserListItemDto } from '../models/users.model';

function str(o: Record<string, unknown>, camel: string, pascal: string): string {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return '';
  }
  return String(v).trim();
}

function bool(o: Record<string, unknown>, camel: string, pascal: string, defaultValue = false): boolean {
  const v = o[camel] ?? o[pascal];
  if (v === null || v === undefined) {
    return defaultValue;
  }
  if (typeof v === 'boolean') {
    return v;
  }
  return String(v).toLowerCase() === 'true';
}

function extractBranchPublicIds(o: Record<string, unknown>): string[] | null | undefined {
  const direct = o['branchPublicIds'] ?? o['BranchPublicIds'];
  if (Array.isArray(direct) && direct.length) {
    return direct.map((id) => normalizeGuidString(String(id))).filter(Boolean);
  }
  const access = o['branchAccess'] ?? o['BranchAccess'];
  if (!Array.isArray(access)) {
    return null;
  }
  const ids = access
    .map((item) => {
      const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return normalizeGuidString(str(rec, 'branchPublicId', 'BranchPublicId'));
    })
    .filter(Boolean);
  return ids.length ? ids : null;
}

function normalizeUserRoles(raw: unknown): RoleSummary[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((item): RoleSummary => {
    if (typeof item === 'string') {
      const code = item.trim();
      return { rolePublicId: code, code, nameAr: code, nameEn: code };
    }
    const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rolePublicId = normalizeGuidString(str(rec, 'rolePublicId', 'RolePublicId'))
      || normalizeGuidString(str(rec, 'publicId', 'PublicId'));
    return {
      rolePublicId,
      code: str(rec, 'code', 'Code'),
      nameAr: str(rec, 'nameAr', 'NameAr'),
      nameEn: str(rec, 'nameEn', 'NameEn'),
    };
  });
}

export function normalizeUserListItem(raw: unknown): UserListItemDto {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const fullNameAr = str(o, 'fullNameAr', 'FullNameAr');
  const fullNameEn = str(o, 'fullNameEn', 'FullNameEn');
  const legacyFullName = str(o, 'fullName', 'FullName');
  return {
    publicId: normalizeGuidString(str(o, 'publicId', 'PublicId')) || str(o, 'publicId', 'PublicId'),
    userName: str(o, 'userName', 'UserName'),
    fullNameAr: fullNameAr || legacyFullName,
    fullNameEn: fullNameEn || legacyFullName,
    email: str(o, 'email', 'Email'),
    phone: str(o, 'phone', 'Phone'),
    isActive: bool(o, 'isActive', 'IsActive', true),
    isLocked: bool(o, 'isLocked', 'IsLocked', false),
    isSystemUser: bool(o, 'isSystemUser', 'IsSystemUser', false),
    roles: normalizeUserRoles(o['roles'] ?? o['Roles']),
    lastLoginAt: str(o, 'lastLoginAt', 'LastLoginAt') || null,
    branchPublicIds: extractBranchPublicIds(o),
  };
}

export function normalizePagedUserListResult(raw: unknown): PagedResult<UserListItemDto> {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const itemsRaw = (o['items'] ?? o['Items']) as unknown;
  const items = Array.isArray(itemsRaw) ? itemsRaw.map(normalizeUserListItem) : [];
  const pageNumberRaw = o['pageNumber'] ?? o['PageNumber'];
  const pageSizeRaw = o['pageSize'] ?? o['PageSize'];
  const totalCountRaw = o['totalCount'] ?? o['TotalCount'];
  const totalPagesRaw = o['totalPages'] ?? o['TotalPages'];
  return {
    items,
    pageNumber: typeof pageNumberRaw === 'number' ? pageNumberRaw : Number(pageNumberRaw) || 1,
    pageSize: typeof pageSizeRaw === 'number' ? pageSizeRaw : Number(pageSizeRaw) || items.length,
    totalCount: typeof totalCountRaw === 'number' ? totalCountRaw : Number(totalCountRaw) || items.length,
    totalPages: typeof totalPagesRaw === 'number' ? totalPagesRaw : Number(totalPagesRaw) || 0,
  };
}
