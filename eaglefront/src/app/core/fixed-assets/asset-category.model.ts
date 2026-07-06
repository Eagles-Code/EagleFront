export const DepreciationMethod = {
  StraightLine: 1,
  DecliningBalance: 2,
} as const;

export type DepreciationMethodValue = (typeof DepreciationMethod)[keyof typeof DepreciationMethod];

export interface AssetCategoriesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  includeInactive?: boolean;
}

export interface AssetCategoryListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  depreciationMethod: DepreciationMethodValue | string;
  defaultUsefulLifeMonths: number;
  isActive: boolean;
  assetCount: number;
  assetAccountCode: string;
  accumulatedDepreciationAccountCode: string;
  depreciationExpenseAccountCode: string;
}

export interface AssetCategoryDetailDto extends AssetCategoryListItemDto {
  assetAccountPublicId: string;
  accumulatedDepreciationAccountPublicId: string;
  depreciationExpenseAccountPublicId: string;
}

export interface AssetCategoryLookupDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
}

export interface AssetCategoryCreatePayload {
  nameAr: string;
  nameEn: string;
  depreciationMethod: DepreciationMethodValue;
  defaultUsefulLifeMonths: number;
  assetAccountPublicId: string;
  accumulatedDepreciationAccountPublicId: string;
  depreciationExpenseAccountPublicId: string;
}

export interface AssetCategoryUpdatePayload extends AssetCategoryCreatePayload {}
