/** `GET /api/accounting/document-mappings` row */
export interface DocumentAccountingMappingListItemDto {
  publicId: string;
  documentType: string;
  branchPublicId: string | null;
  priority: number;
  isActive: boolean;
}

/** `GET /api/accounting/document-mappings/{publicId}` */
export interface DocumentAccountingMappingDetailDto extends DocumentAccountingMappingListItemDto {
  revenueAccountPublicId: string | null;
  expenseAccountPublicId: string | null;
  inventoryAccountPublicId: string | null;
  taxAccountPublicId: string | null;
  discountAccountPublicId: string | null;
  receivableAccountPublicId: string | null;
  payableAccountPublicId: string | null;
  cogsAccountPublicId: string | null;
  assetAccountPublicId: string | null;
  accumulatedDepreciationAccountPublicId: string | null;
  depreciationExpenseAccountPublicId: string | null;
}

export interface DocumentAccountingMappingDocumentTypeDto {
  code: string;
  labelEn: string;
  labelAr: string;
}

export interface DocumentAccountingMappingsListQuery {
  pageNumber: number;
  pageSize: number;
  documentType?: string | null;
  branchPublicId?: string | null;
  includeInactive?: boolean;
}

export interface DocumentAccountingMappingCreatePayload {
  documentType: string;
  branchPublicId: string | null;
  priority: number;
  revenueAccountPublicId: string | null;
  expenseAccountPublicId: string | null;
  inventoryAccountPublicId: string | null;
  taxAccountPublicId: string | null;
  discountAccountPublicId: string | null;
  receivableAccountPublicId: string | null;
  payableAccountPublicId: string | null;
  cogsAccountPublicId: string | null;
  assetAccountPublicId: string | null;
  accumulatedDepreciationAccountPublicId: string | null;
  depreciationExpenseAccountPublicId: string | null;
}

export interface DocumentAccountingMappingUpdatePayload extends DocumentAccountingMappingCreatePayload {
  isActive: boolean;
}
