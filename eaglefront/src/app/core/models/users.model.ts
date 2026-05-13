import type { RoleSummary } from './identity.model';

/**
 * `GET users` row — see docs/01 Auth-Identity.
 * `roles` may be string codes only or full role summaries depending on API version.
 */
export interface UserListItemDto {
  publicId: string;
  userName: string;
  fullNameEn: string;
  fullNameAr: string;
  email: string;
  phone: string;
  isActive: boolean;
  isLocked: boolean;
  roles: string[] | RoleSummary[];
  lastLoginAt: string | null;
  /** When the API returns assigned branches for this user (e.g. GET user detail). */
  branchPublicIds?: string[] | null;
}

/** `GET users/summary` — docs/01 Auth-Identity */
export interface UsersSummaryDto {
  totalActiveUsers: number;
  pendingInvitations: number;
  systemHealthPercent: number;
  growthPercentFromLastMonth: number;
}

export interface UsersListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
  status?: string | null;
  rolePublicId?: string | null;
}

/** `PATCH users/{publicId}` — shape depends on API; common Eagle-style fields. */
export interface UserUpdatePayload {
  fullNameAr?: string;
  fullNameEn?: string;
  phone?: string;
  email?: string;
  isActive?: boolean;
  /** If supported by API (see docs/01 Auth-Identity). */
  rolePublicIds?: string[];
  branchPublicIds?: string[];
}

/** `POST users` — convention aligned with list row fields; confirm against API docs. */
export interface UserCreatePayload {
  userName: string;
  password: string;
  email: string;
  phone: string;
  fullNameAr: string;
  fullNameEn: string;
  isActive?: boolean;
  rolePublicIds?: string[];
  branchPublicIds?: string[];
}
