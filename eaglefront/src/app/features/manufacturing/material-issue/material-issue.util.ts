import type { ProductionOrderComponentDto } from '../../../core/manufacturing/production-order.model';

export interface MaterialIssueProgress {
  percent: number;
  requiredCount: number;
  completedCount: number;
}

export type MaterialIssueValidationErrorKey =
  | 'manufacturingMaterialIssue.errors.qtyRequired'
  | 'manufacturingMaterialIssue.errors.qtyExceedsRemaining'
  | 'manufacturingMaterialIssue.errors.qtyExceedsAvailable';

export function availableQtyFromBalance(onHandQty: number, reservedQty: number): number {
  return Math.max(0, onHandQty - reservedQty);
}

export function issueQtyForRow(remainingQty: number, availableQty: number | null): number {
  if (remainingQty <= 0) {
    return 0;
  }
  if (availableQty === null) {
    return remainingQty;
  }
  return Math.min(remainingQty, Math.max(0, availableQty));
}

export function isShortage(remainingQty: number, availableQty: number | null): boolean {
  if (remainingQty <= 0 || availableQty === null) {
    return false;
  }
  return availableQty < remainingQty;
}

export function computeIssueProgress(
  components: Pick<ProductionOrderComponentDto, 'plannedQty' | 'issuedQty'>[],
): MaterialIssueProgress {
  const requiredCount = components.length;
  if (requiredCount === 0) {
    return { percent: 0, requiredCount: 0, completedCount: 0 };
  }

  let totalPlanned = 0;
  let totalIssued = 0;
  let completedCount = 0;

  for (const row of components) {
    totalPlanned += row.plannedQty;
    totalIssued += row.issuedQty;
    if (row.plannedQty > 0 && row.issuedQty >= row.plannedQty) {
      completedCount += 1;
    }
  }

  const percent = totalPlanned > 0 ? Math.round((totalIssued / totalPlanned) * 100) : 0;
  return { percent, requiredCount, completedCount };
}

export function validateIssueQty(
  qty: number,
  remainingQty: number,
  availableQty: number | null,
): MaterialIssueValidationErrorKey | null {
  if (!Number.isFinite(qty) || qty <= 0) {
    return null;
  }
  if (qty > remainingQty) {
    return 'manufacturingMaterialIssue.errors.qtyExceedsRemaining';
  }
  if (availableQty !== null && qty > availableQty) {
    return 'manufacturingMaterialIssue.errors.qtyExceedsAvailable';
  }
  return null;
}

export function matchComponentByScan(
  code: string,
  components: ProductionOrderComponentDto[],
): ProductionOrderComponentDto | null {
  const normalized = code.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  return (
    components.find((row) => row.productCode?.trim().toLowerCase() === normalized) ??
    components.find((row) => row.publicId.trim().toLowerCase() === normalized) ??
    null
  );
}
