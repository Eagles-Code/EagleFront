export interface TeardownReasonCodeListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  description?: string | null;
  isActive: boolean;
}

export type TeardownReasonCodeDetailDto = TeardownReasonCodeListItemDto;

export interface TeardownReasonCodeLookupItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface TeardownReasonCodesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  includeInactive?: boolean;
}

export interface TeardownReasonCodeCreatePayload {
  code: string;
  nameAr: string;
  nameEn: string;
  description?: string | null;
}

export interface TeardownReasonCodeUpdatePayload extends TeardownReasonCodeCreatePayload {
  isActive: boolean;
}
