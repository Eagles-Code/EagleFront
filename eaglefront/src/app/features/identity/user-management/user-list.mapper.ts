import type { RoleSummary } from '../../../core/models/identity.model';
import type { UserListItemDto, UsersListQuery } from '../../../core/models/users.model';

export type UserAccountStatus = 'active' | 'locked' | 'inactive';

export interface UserManagementRow {
  publicId: string;
  userName: string;
  email: string;
  fullNameAr: string;
  fullNameEn: string;
  phone: string;
  roles: RoleSummary[];
  isLocked: boolean;
  isSystemUser: boolean;
  accountStatus: UserAccountStatus;
  lastLoginAt: string | null;
}

function mapRoles(raw: UserListItemDto['roles']): RoleSummary[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((r, i) => {
    if (typeof r === 'string') {
      const code = r;
      return {
        rolePublicId: `code:${i}:${code}`,
        code,
        nameAr: code,
        nameEn: code,
      };
    }
    return {
      rolePublicId: r.rolePublicId,
      code: r.code,
      nameAr: r.nameAr,
      nameEn: r.nameEn,
    };
  });
}

function deriveAccountStatus(dto: UserListItemDto): UserAccountStatus {
  if (dto.isLocked) {
    return 'locked';
  }
  if (!dto.isActive) {
    return 'inactive';
  }
  return 'active';
}

export function mapUserListItemToRow(dto: UserListItemDto): UserManagementRow {
  return {
    publicId: dto.publicId,
    userName: dto.userName,
    email: dto.email,
    fullNameAr: dto.fullNameAr,
    fullNameEn: dto.fullNameEn,
    phone: dto.phone,
    roles: mapRoles(dto.roles),
    isLocked: dto.isLocked,
    isSystemUser: dto.isSystemUser ?? dto.userName.trim().toLowerCase() === 'admin',
    accountStatus: deriveAccountStatus(dto),
    lastLoginAt: dto.lastLoginAt,
  };
}

/** Maps UI filter to Eagle query params (Pascal-case status values per typical .NET APIs). */
export function usersListQueryFromFilters(input: {
  pageNumber: number;
  pageSize: number;
  search: string;
  status: 'all' | UserAccountStatus;
}): UsersListQuery {
  const base: UsersListQuery = {
    pageNumber: input.pageNumber,
    pageSize: input.pageSize,
    search: input.search.trim() || null,
  };
  if (input.status === 'all') {
    return { ...base, includeInactive: true };
  }
  if (input.status === 'active') {
    return { ...base, includeInactive: false, status: 'Active' };
  }
  if (input.status === 'locked') {
    return { ...base, includeInactive: true, status: 'Locked' };
  }
  return { ...base, includeInactive: true, status: 'Inactive' };
}
