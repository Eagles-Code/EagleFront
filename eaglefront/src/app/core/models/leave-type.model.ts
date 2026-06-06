/** `GET /api/hr/leave-types` row */
export interface LeaveTypeListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isPaid: boolean;
  annualBalanceDays: number;
  description: string | null;
  allowBalanceCarryover: boolean;
  isActive: boolean;
}

/** `GET /api/hr/leave-types/{publicId}` */
export type LeaveTypeDetailDto = LeaveTypeListItemDto;

/** `GET /api/hr/leave-types/lookup` */
export interface LeaveTypeLookupItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isPaid: boolean;
}

export interface LeaveTypesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  includeInactive?: boolean;
}

export interface LeaveTypeCreatePayload {
  nameAr: string;
  nameEn: string;
  isPaid: boolean;
  annualBalanceDays: number;
  description?: string | null;
  allowBalanceCarryover: boolean;
}

export interface LeaveTypeUpdatePayload extends LeaveTypeCreatePayload {
  isActive: boolean;
}
