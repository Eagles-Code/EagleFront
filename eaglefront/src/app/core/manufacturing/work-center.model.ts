/** `GET /api/manufacturing/work-centers` row */
export interface WorkCenterListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  branchPublicId: string;
  branchNameAr: string;
  branchNameEn: string;
  hourlyLaborRate: number;
  hourlyOverheadRate: number;
  capacityHoursPerDay: number;
  linkedMaintenanceAssetPublicId: string | null;
  linkedMaintenanceAssetCode: string | null;
  isActive: boolean;
}

/** `GET /api/manufacturing/work-centers/{publicId}` */
export interface WorkCenterDetailDto extends WorkCenterListItemDto {
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface WorkCentersListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  branchPublicId?: string | null;
  isActive?: boolean | null;
}

export interface WorkCenterCreatePayload {
  nameAr: string;
  nameEn: string;
  branchPublicId: string;
  hourlyLaborRate: number;
  hourlyOverheadRate: number;
  capacityHoursPerDay: number;
  linkedMaintenanceAssetPublicId: string | null;
  isActive: boolean;
}

export interface WorkCenterUpdatePayload {
  nameAr: string;
  nameEn: string;
  hourlyLaborRate: number;
  hourlyOverheadRate: number;
  capacityHoursPerDay: number;
  linkedMaintenanceAssetPublicId: string | null;
  isActive: boolean;
}

export interface WorkCenterImportRowErrorDto {
  rowNumber: number;
  message: string;
  code: string | null;
}

export interface WorkCenterImportResultDto {
  totalRows: number;
  successCount: number;
  failureCount: number;
  errors: WorkCenterImportRowErrorDto[];
}
