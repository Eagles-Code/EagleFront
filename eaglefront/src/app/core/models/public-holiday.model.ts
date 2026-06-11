export interface PublicHolidayListItemDto {
  publicId: string;
  nameAr: string;
  nameEn: string;
  fromDate: string;
  toDate: string;
  isPaid: boolean;
  isActive: boolean;
  branchPublicId: string | null;
  branchNameAr: string | null;
  branchNameEn: string | null;
  scopeLabel: 'company' | 'branch' | string;
}

export type PublicHolidayDetailDto = PublicHolidayListItemDto;

export interface PublicHolidaysListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  branchPublicId?: string | null;
  year?: number | null;
  includeInactive?: boolean;
}

export interface PublicHolidayCreatePayload {
  branchPublicId: string | null;
  nameAr: string;
  nameEn: string;
  fromDate: string;
  toDate: string;
  isPaid: boolean;
  isActive?: boolean;
}

export interface PublicHolidayUpdatePayload extends PublicHolidayCreatePayload {
  isActive: boolean;
}
