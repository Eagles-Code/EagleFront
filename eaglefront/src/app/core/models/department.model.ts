/** `GET /api/hr/departments` row */
export interface DepartmentListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  branchPublicId: string | null;
  branchNameAr: string | null;
  branchNameEn: string | null;
  costCenterPublicId: string | null;
  isActive: boolean;
  employeeCount: number | null;
}

/** `GET /api/hr/departments/{publicId}` */
export type DepartmentDetailDto = DepartmentListItemDto;

/** `GET /api/hr/departments/lookup` */
export interface DepartmentLookupItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface DepartmentsListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  includeInactive?: boolean;
  branchPublicId?: string | null;
}

export interface DepartmentCreatePayload {
  branchPublicId: string | null;
  costCenterPublicId?: string | null;
  nameAr: string;
  nameEn: string;
}

export interface DepartmentUpdatePayload {
  branchPublicId: string | null;
  costCenterPublicId?: string | null;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}
