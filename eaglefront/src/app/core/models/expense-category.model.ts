/** `GET /api/treasury/expense-categories` row */
export interface ExpenseCategoryListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
  defaultExpenseAccountPublicId: string | null;
  defaultExpenseAccountCode: string | null;
  defaultExpenseAccountNameAr: string | null;
  defaultExpenseAccountNameEn: string | null;
}

/** `GET /api/treasury/expense-categories/{publicId}` */
export type ExpenseCategoryDetailDto = ExpenseCategoryListItemDto;

export interface ExpenseCategoriesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  includeInactive?: boolean;
}

export interface ExpenseCategoryCreatePayload {
  nameAr: string;
  nameEn: string;
  defaultExpenseAccountPublicId: string | null;
}

export interface ExpenseCategoryUpdatePayload {
  nameAr: string;
  nameEn: string;
  defaultExpenseAccountPublicId: string | null;
  isActive: boolean;
}
