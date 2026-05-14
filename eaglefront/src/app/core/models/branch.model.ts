/** `GET /api/branches` row — docs/02-CORE-SETUP.md §2 Branches. */
export interface BranchListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  organizationPublicId: string;
  countryPublicId?: string | null;
  isActive: boolean;
  isMain: boolean;
  /** Optional location line for table subtitle when API provides it. */
  addressLine?: string | null;
}

/** `GET /api/branches/{publicId}` — same fields as list + detail context. */
export interface BranchDetailDto extends BranchListItemDto {}

export interface BranchesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
  organizationPublicId?: string | null;
}

export interface BranchCreatePayload {
  organizationPublicId: string;
  nameAr: string;
  nameEn: string;
  countryPublicId?: string | null;
  isMain?: boolean;
}

export interface BranchUpdatePayload {
  /** Echo server-generated code — backend may require it on PUT. */
  code: string;
  organizationPublicId: string;
  nameAr: string;
  nameEn: string;
  countryPublicId?: string | null;
  isMain?: boolean;
  isActive: boolean;
}
