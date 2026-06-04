/** `GET /api/hr/job-titles` row */
export interface JobTitleListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  departmentPublicId: string | null;
  departmentNameAr: string | null;
  departmentNameEn: string | null;
  isActive: boolean;
  employeeCount: number | null;
}

/** `GET /api/hr/job-titles/{publicId}` */
export type JobTitleDetailDto = JobTitleListItemDto;

/** `GET /api/hr/job-titles/lookup` */
export interface JobTitleLookupItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface JobTitlesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  includeInactive?: boolean;
  departmentPublicId?: string | null;
}

export interface JobTitleCreatePayload {
  departmentPublicId: string | null;
  nameAr: string;
  nameEn: string;
}

export interface JobTitleUpdatePayload {
  departmentPublicId: string | null;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
}
