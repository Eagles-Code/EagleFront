import type { ProductionOrderComponentDto } from '../../core/manufacturing/production-order.model';

export type ByProductDraftValidationKey =
  | 'manufacturingProductionOrderDetail.byProductValidation.productRequired'
  | 'manufacturingProductionOrderDetail.byProductValidation.qtyMin'
  | 'manufacturingProductionOrderDetail.byProductValidation.costShareRange';

export function computeTotalCostSharePercent(rows: readonly ProductionOrderComponentDto[]): number {
  return rows.reduce((sum, row) => sum + (Number(row.costSharePercentage) || 0), 0);
}

export function validateByProductDraft(
  productPublicId: string,
  plannedQty: number,
  costSharePercentage: number,
): ByProductDraftValidationKey | null {
  if (!productPublicId.trim()) {
    return 'manufacturingProductionOrderDetail.byProductValidation.productRequired';
  }
  if (!Number.isFinite(plannedQty) || plannedQty <= 0) {
    return 'manufacturingProductionOrderDetail.byProductValidation.qtyMin';
  }
  if (!Number.isFinite(costSharePercentage) || costSharePercentage < 0 || costSharePercentage > 100) {
    return 'manufacturingProductionOrderDetail.byProductValidation.costShareRange';
  }
  return null;
}

export function filterMaterialComponents(
  rows: readonly ProductionOrderComponentDto[],
): ProductionOrderComponentDto[] {
  return rows.filter((row) => !row.isByProduct);
}

export function wouldExceedTotalCostShare(
  rows: readonly ProductionOrderComponentDto[],
  newCostSharePercentage: number,
  excludePublicId?: string | null,
): boolean {
  const current = rows
    .filter((row) => row.isByProduct && row.publicId !== excludePublicId)
    .reduce((sum, row) => sum + (Number(row.costSharePercentage) || 0), 0);
  return current + newCostSharePercentage > 100.0000001;
}
