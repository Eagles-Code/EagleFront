/** `GET /api/categories` row and tree node base fields. */
export interface CategoryListItemDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  logoUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  parentCategoryPublicId: string | null;
  parentCategoryNameAr: string | null;
  parentCategoryNameEn: string | null;
}

/** `GET /api/categories/tree` node */
export interface CategoryTreeNodeDto extends CategoryListItemDto {
  children: CategoryTreeNodeDto[];
}

/** `GET /api/categories/{publicId}` */
export interface CategoryDetailDto extends CategoryListItemDto {
  breadcrumbPathFromRoot: string[];
}

/** `GET /api/categories/lookup` */
export interface CategoryLookupItem {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  logoUrl: string | null;
  displayOrder: number;
  isActive: boolean;
  parentCategoryPublicId: string | null;
}

export interface CategoriesListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
  parentCategoryPublicId?: string | null;
}

export interface CategoriesTreeQuery {
  includeInactive?: boolean;
}

export interface CategoriesLookupQuery {
  includeInactive?: boolean;
  parentCategoryPublicId?: string | null;
}

export interface CategoryCreatePayload {
  parentCategoryPublicId?: string | null;
  nameAr: string;
  nameEn: string;
  displayOrder?: number | null;
  logoImage?: File | null;
}

export interface CategoryUpdatePayload extends CategoryCreatePayload {
  code: string;
  isActive: boolean;
}
