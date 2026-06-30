/** `GET /api/accounting/cost-centers` row. */
export interface CostCenterListItemDto {
  publicId: string;
  code: string;
  parentCostCenterPublicId: string | null;
  nameAr: string;
  nameEn: string;
  isActive: boolean;
  annualBudget: number | null;
}

/** `GET /api/accounting/cost-centers/{publicId}`. */
export interface CostCenterDetailDto extends CostCenterListItemDto {}

/** `GET /api/accounting/cost-centers/lookup` row. */
export interface CostCenterLookupDto {
  publicId: string;
  code: string;
  nameAr: string;
  nameEn: string;
  annualBudget: number | null;
}

export interface CostCentersListQuery {
  pageNumber: number;
  pageSize: number;
  search?: string | null;
  sortBy?: string | null;
  descending?: boolean;
  includeInactive?: boolean;
}

export interface CostCenterCreatePayload {
  nameAr: string;
  nameEn: string;
  parentCostCenterPublicId: string | null;
  annualBudget: number | null;
}

export interface CostCenterUpdatePayload {
  nameAr: string;
  nameEn: string;
  parentCostCenterPublicId: string | null;
  annualBudget: number | null;
}

/** `GET /api/accounting/reports/cost-center-activity` line. */
export interface CostCenterActivityLineDto {
  costCenterPublicId: string;
  parentCostCenterPublicId: string | null;
  code: string;
  nameAr: string;
  nameEn: string;
  depth: number;
  isGroup: boolean;
  totalDebit: number;
  totalCredit: number;
  netDebitMinusCredit: number;
}

export interface CostCenterActivityReportDto {
  fromDate: string;
  toDate: string;
  lines: CostCenterActivityLineDto[];
}
